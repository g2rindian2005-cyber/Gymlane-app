// Digital membership card + QR code + attendance history.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Badge, Card, Empty, Spinner, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');

export default function MemberCard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [qr, setQr] = useState(null);
  const [profile, setProfile] = useState(null);
  const [history, setHistory] = useState([]);
  const [subs, setSubs] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [q, p, h, s] = await Promise.all([
          api.get('/attendance/my-qr'),
          api.get('/members/me/profile'),
          api.get('/attendance/me'),
          api.get('/subscriptions'),
        ]);
        setQr(q.data);
        setProfile(p.data);
        setHistory(list(h.data));
        setSubs(list(s.data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading your card…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const current = subs.find((s) => s.status === 'ACTIVE') || subs[0];
  const name = profile?.user?.fullName || user?.fullName || '—';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Membership Card</h1>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="overflow-hidden rounded-2xl bg-gradient-to-br from-neon via-neon-soft to-emerald-500 p-6 text-black shadow-lg">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-black/70">Gymlane</div>
              <div className="mt-4 text-2xl font-bold">{name}</div>
              <div className="mt-1 text-sm text-black/70">{profile?.user?.email || user?.email || ''}</div>
            </div>
            <Badge tone="gray">GYM</Badge>
          </div>
          <div className="mt-8 grid grid-cols-3 gap-3 text-sm">
            <div><div className="text-xs text-black/70">Membership ID</div><div className="font-mono font-bold">{qr?.membershipId || profile?.membershipId || '—'}</div></div>
            <div><div className="text-xs text-black/70">Plan</div><div className="font-semibold">{current?.plan?.name || '—'}</div></div>
            <div><div className="text-xs text-black/70">Expires</div><div className="font-semibold">{formatDate(current?.endDate)}</div></div>
          </div>
          <div className="mt-6 flex items-center justify-between text-xs text-black/70">
            <span>Status: {profile?.status || current?.status || '—'}</span>
            <span>Show this QR at reception to check in.</span>
          </div>
        </div>

        <Card className="flex flex-col items-center justify-center text-center">
          <h2 className="text-lg font-semibold">Check-in QR</h2>
          {qr?.qrDataUrl ? (
            <>
              <img src={qr.qrDataUrl} alt="Membership QR code" className="mt-3 h-56 w-56 rounded-xl bg-white p-2" />
              <p className="mt-3 font-mono text-sm text-gray-300">{qr.membershipId}</p>
              <p className="mt-1 text-xs text-gray-500">Scan this code at reception. The code refreshes from the server each visit.</p>
            </>
          ) : (
            <Empty message="QR code is not available right now." />
          )}
        </Card>
      </div>

      <Card>
        <h2 className="text-lg font-semibold">Attendance history</h2>
        {history.length === 0 ? <Empty message="No attendance records yet." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Date</th><th>Check-in</th><th>Check-out</th><th>Source</th></tr></thead>
              <tbody>
                {history.map((a) => (
                  <tr key={a.id} className="border-b border-gray-800/60">
                    <td className="py-2">{formatDate(a.checkInAt)}</td>
                    <td>{fmtTime(a.checkInAt)}</td>
                    <td>{fmtTime(a.checkOutAt)}</td>
                    <td>{a.source || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
