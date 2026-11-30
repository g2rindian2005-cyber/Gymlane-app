// Member dashboard — membership status, QR shortcut, recent logs, progress, notifications.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, Empty, Spinner, StatCard, formatDate, formatINR } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const daysLeft = (end) => (end ? Math.max(0, Math.ceil((new Date(end) - Date.now()) / 86400000)) : null);
const statusTone = (s) => ({ ACTIVE: 'green', EXPIRED: 'red', CANCELLED: 'red', PENDING: 'amber' }[s] || 'gray');

export default function MemberDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [subs, setSubs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState(null);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [s, l, p, n] = await Promise.all([
          api.get('/subscriptions'),
          api.get('/workouts/logs/me'),
          api.get('/progress/summary'),
          api.get('/notifications'),
        ]);
        setSubs(list(s.data));
        setLogs(list(l.data));
        setSummary(p.data);
        setNotifications(list(n.data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const markRead = async (id) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setNotifications((ns) => ns.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
    } catch { /* non-fatal */ }
  };
  const markAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      setNotifications((ns) => ns.map((x) => ({ ...x, isRead: true })));
    } catch { /* non-fatal */ }
  };

  if (loading) return <Spinner label="Loading your dashboard…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const current = subs.find((s) => s.status === 'ACTIVE') || subs[0];
  const left = current ? daysLeft(current.endDate) : null;
  const unread = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Welcome back, {user?.fullName || 'Member'} 👋</h1>
          <p className="mt-1 text-sm text-gray-400">Here is your gym at a glance.</p>
        </div>
        <Link to="/member/card"><Button>Show my QR card</Button></Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Membership" value={current ? current.plan?.name || 'Plan' : '—'} sub={current ? `Expires ${formatDate(current.endDate)}` : 'No subscription yet'} />
        <StatCard label="Days left" value={left ?? '—'} sub={current ? current.status : ''} accent={left !== null && left <= 7 ? 'text-red-400' : 'text-neon-soft'} />
        <StatCard label="Workouts logged" value={logs.length} sub="All time" />
        <StatCard label="Unread notifications" value={unread} sub={`${notifications.length} total`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Current subscription</h2>
          {current ? (
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between"><span className="text-gray-400">Plan</span><span className="font-medium">{current.plan?.name || '—'}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Price paid</span><span>{formatINR(current.pricePaid ?? current.plan?.price)}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Start</span><span>{formatDate(current.startDate)}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Ends</span><span>{formatDate(current.endDate)}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Status</span><Badge tone={statusTone(current.status)}>{current.status}</Badge></div>
              {left !== null && left <= 7 && <p className="rounded-lg bg-amber-900/40 px-3 py-2 text-xs text-amber-300">Your membership expires in {left} day{left === 1 ? '' : 's'} — please renew at reception.</p>}
            </div>
          ) : (
            <Empty message="You have no subscription yet. Visit reception to get a plan." />
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Progress summary</h2>
            <Link to="/member/progress" className="text-sm text-neon-soft hover:underline">View progress →</Link>
          </div>
          {summary?.latest ? (
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center justify-between"><span className="text-gray-400">Latest weight</span><span className="font-medium">{summary.latest.weightKg ?? '—'} kg</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">BMI</span><span className="font-medium">{summary.latest.bmi ?? '—'}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">BMI category</span><span>{summary.bmiCategory || '—'}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Weight change</span><span className={summary.weightChangeKg > 0 ? 'text-red-400' : 'text-emerald-400'}>{summary.weightChangeKg == null ? '—' : `${summary.weightChangeKg > 0 ? '+' : ''}${summary.weightChangeKg} kg`}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Period</span><span>{summary.periodDays ?? 30} days</span></div>
            </div>
          ) : (
            <Empty message="No progress logged yet. Log your first weight on the Progress page." />
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent workout logs</h2>
            <Link to="/member/workouts" className="text-sm text-neon-soft hover:underline">All workouts →</Link>
          </div>
          {logs.length === 0 ? <Empty message="No workouts logged yet." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {logs.slice(0, 5).map((l) => (
                <li key={l.id} className="flex items-center justify-between py-2">
                  <span>{l.exerciseName} <span className="text-gray-500">· {l.plan?.title || 'Custom'}</span></span>
                  <span className="text-gray-400">{l.setsDone ?? '—'} sets × {l.repsDone ?? '—'} reps · {formatDate(l.createdAt || l.loggedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Notifications {unread > 0 && <Badge tone="orange">{unread} unread</Badge>}</h2>
            {unread > 0 && <button onClick={markAllRead} className="text-sm text-neon-soft hover:underline">Mark all read</button>}
          </div>
          {notifications.length === 0 ? <Empty message="No notifications." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {notifications.slice(0, 6).map((n) => (
                <li key={n.id} className={`flex items-start justify-between gap-3 py-2 ${n.isRead ? 'opacity-60' : ''}`}>
                  <div><div className="font-medium">{n.title}</div><div className="text-gray-400">{n.message}</div></div>
                  {!n.isRead && <button onClick={() => markRead(n.id)} className="shrink-0 text-xs text-neon-soft hover:underline">Mark read</button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
