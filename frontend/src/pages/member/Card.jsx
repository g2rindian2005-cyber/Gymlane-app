// Digital membership card + QR code + attendance history — FitManager Pro style.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Badge, Card, Empty, PageHeader, Spinner, Table, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
const statusTone = (s) => ({ ACTIVE: 'green', EXPIRED: 'red', CANCELLED: 'red', PENDING: 'amber' }[s] || 'gray');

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
  const membershipId = qr?.membershipId || profile?.membershipId || '—';
  const status = profile?.status || current?.status || '—';

  return (
    <div className="space-y-5">
      <PageHeader title="My Membership Card" subtitle="Your digital gym card — show the QR at reception to check in." />

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Visual membership card */}
        <div className="glass relative overflow-hidden p-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-neon shadow-[0_0_16px_rgba(57,255,20,0.6)]" />
          <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-neon/10 blur-2xl" />
          <div className="relative">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-neon text-xl font-black text-black shadow-[0_0_20px_rgba(57,255,20,0.4)]">G</span>
                <div>
                  <div className="text-lg font-extrabold leading-none tracking-tight">Gymlane</div>
                  <div className="mt-0.5 text-[11px] text-gray-400">Stronger. Healthier. Happier.</div>
                </div>
              </div>
              <Badge tone={statusTone(status)}>{status}</Badge>
            </div>
            <div className="mt-6 flex items-center gap-4">
              <Avatar name={name} size="h-14 w-14 text-lg" />
              <div className="min-w-0">
                <div className="truncate text-2xl font-extrabold tracking-tight">{name}</div>
                <div className="truncate text-sm text-gray-400">{profile?.user?.email || user?.email || ''}</div>
              </div>
            </div>
            <div className="mt-7 grid grid-cols-3 gap-3 border-t border-white/10 pt-4 text-sm">
              <div><div className="text-xs text-gray-400">Membership ID</div><div className="mt-0.5 font-mono font-bold text-neon-soft">{membershipId}</div></div>
              <div><div className="text-xs text-gray-400">Plan</div><div className="mt-0.5 font-semibold">{current?.plan?.name || '—'}</div></div>
              <div><div className="text-xs text-gray-400">Expires</div><div className="mt-0.5 font-semibold">{formatDate(current?.endDate)}</div></div>
            </div>
            {profile?.trainer && (
              <p className="mt-4 text-xs text-gray-400">Trainer: <span className="text-gray-200">{profile.trainer?.user?.fullName || '—'}</span></p>
            )}
          </div>
        </div>

        {/* Check-in QR */}
        <Card className="flex flex-col items-center justify-center text-center">
          <h2 className="text-base font-bold">Check-in QR</h2>
          {qr?.qrDataUrl ? (
            <>
              <img src={qr.qrDataUrl} alt="Membership QR code" className="mt-3 h-56 w-56 rounded-xl bg-white p-2 ring-1 ring-neon/50 shadow-[0_0_24px_rgba(57,255,20,0.25)]" />
              <p className="mt-3 font-mono text-sm font-semibold text-neon-soft">{qr.membershipId}</p>
              <p className="mt-1 text-xs text-gray-500">Scan this code at reception. The code refreshes from the server each visit.</p>
            </>
          ) : (
            <Empty message="QR code is not available right now." />
          )}
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-bold">Attendance history</h2>
        {history.length === 0 ? <Empty message="No attendance records yet." /> : (
          <Table headers={['Date', 'Check-in', 'Check-out', 'Source']}>
            {history.map((a) => (
              <tr key={a.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                <td className="py-2.5 pr-3">{formatDate(a.checkInAt)}</td>
                <td className="py-2.5 pr-3">{fmtTime(a.checkInAt)}</td>
                <td className="py-2.5 pr-3">{fmtTime(a.checkOutAt)}</td>
                <td className="py-2.5">{a.source || '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
