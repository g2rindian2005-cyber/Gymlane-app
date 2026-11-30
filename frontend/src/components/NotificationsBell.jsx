// Notification bell for the topbar — unread badge, dropdown list, mark-read.
// Fetches GET /notifications (own notifications, newest first).
// NOT wired into Layout.jsx — the parent does that.
import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../api/client';
import { disconnectSocket, getSocket } from '../api/socket';
import { useAuth } from '../context/AuthContext';

function timeAgo(iso) {
  if (!iso) return '';
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

const TYPE_TONE = {
  EXPIRY_REMINDER: 'bg-amber-900/60 text-amber-300',
  PAYMENT: 'bg-emerald-900/60 text-emerald-300',
  WORKOUT: 'bg-blue-900/60 text-blue-300',
  SESSION: 'bg-blue-900/60 text-blue-300',
  INACTIVE: 'bg-gray-800 text-gray-300',
  SYSTEM: 'bg-gray-800 text-gray-300',
};

export default function NotificationsBell() {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const boxRef = useRef(null);
  const { user } = useAuth();

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications', { params: { limit: 20 } });
      const list = Array.isArray(data.items) ? data.items : [];
      setItems(list);
      setUnread(typeof data.unread === 'number' ? data.unread : list.filter((n) => !n.isRead).length);
      setError('');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Live updates: join the user's Socket.IO room so a new notification
  // re-fetches the list (and the unread badge) without a page refresh.
  // REST polling on mount/open above stays as the fallback.
  useEffect(() => {
    if (!user?.id) {
      disconnectSocket();
      return undefined;
    }
    const socket = getSocket();
    const join = () => socket.emit('join', user.id);
    socket.on('connect', join);
    socket.on('notification', load);
    socket.connect();
    join();
    return () => {
      socket.off('connect', join);
      socket.off('notification', load);
    };
  }, [user?.id, load]);

  // Refresh whenever the dropdown is opened.
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  // Close on outside click / Escape.
  useEffect(() => {
    if (!open) return;
    function onDocClick(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  async function markRead(n) {
    if (n.isRead) return;
    // Optimistic update; roll back on failure.
    setItems((list) => list.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
    setUnread((u) => Math.max(0, u - 1));
    try {
      await api.post(`/notifications/${n.id}/read`);
    } catch {
      load();
    }
  }

  async function markAllRead() {
    if (unread === 0) return;
    setItems((list) => list.map((x) => ({ ...x, isRead: true })));
    setUnread(0);
    try {
      await api.post('/notifications/read-all');
    } catch {
      load();
    }
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        className="relative rounded-lg p-2 text-gray-300 transition hover:bg-gray-800 hover:text-white"
      >
        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
          />
        </svg>
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-neon px-1 text-[11px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-xl border border-gray-800 bg-gray-900 shadow-xl">
          <div className="flex items-center justify-between border-b border-gray-800 px-4 py-3">
            <h3 className="text-sm font-semibold text-gray-100">Notifications</h3>
            <button
              type="button"
              onClick={markAllRead}
              disabled={unread === 0}
              className="text-xs font-medium text-neon-soft hover:text-neon-light disabled:opacity-40"
            >
              Mark all read
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <p className="px-4 py-8 text-center text-sm text-gray-400">Loading…</p>
            ) : error ? (
              <p className="px-4 py-8 text-center text-sm text-red-300">{error}</p>
            ) : items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-gray-400">No notifications yet.</p>
            ) : (
              <ul className="divide-y divide-gray-800">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => markRead(n)}
                      className={`block w-full px-4 py-3 text-left transition hover:bg-gray-800/70 ${
                        n.isRead ? 'opacity-70' : 'bg-neon/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-gray-100">{n.title}</p>
                        {!n.isRead && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-neon" />}
                      </div>
                      <p className="mt-0.5 text-xs leading-relaxed text-gray-400">{n.message}</p>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${TYPE_TONE[n.type] || TYPE_TONE.SYSTEM}`}
                        >
                          {n.type || 'SYSTEM'}
                        </span>
                        <span className="text-[11px] text-gray-500">{timeAgo(n.createdAt)}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
