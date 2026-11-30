// Receptionist dashboard — today's attendance, new members, expiring soon, quick actions.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { Card, Empty, Spinner, StatCard, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const isToday = (d) => d && new Date(d).toDateString() === new Date().toDateString();
const daysLeft = (end) => (end ? Math.ceil((new Date(end) - Date.now()) / 86400000) : null);

export default function ReceptionDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [today, setToday] = useState([]);
  const [members, setMembers] = useState([]);
  const [subs, setSubs] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [t, m, s] = await Promise.all([
          api.get('/attendance/today'),
          api.get('/members?limit=100'),
          api.get('/subscriptions?limit=100'),
        ]);
        setToday(list(t.data));
        setMembers(list(m.data));
        setSubs(list(s.data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading reception dashboard…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const newToday = members.filter((m) => isToday(m.createdAt || m.user?.createdAt));
  const expiring = subs.filter((s) => {
    const left = daysLeft(s.endDate);
    return s.status === 'ACTIVE' && left !== null && left >= 0 && left <= 30;
  }).sort((a, b) => new Date(a.endDate) - new Date(b.endDate));
  const checkedInNow = today.filter((a) => a.checkInAt && !a.checkOutAt).length;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Reception Dashboard</h1>
      <p className="text-sm text-gray-400">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Check-ins today" value={today.length} sub={`${checkedInNow} currently in the gym`} />
        <StatCard label="New members today" value={newToday.length} sub={`${members.length} total members`} />
        <StatCard label="Expiring within 30 days" value={expiring.length} sub="Active subscriptions" accent={expiring.length ? 'text-amber-400' : 'text-emerald-400'} />
        <StatCard label="Checked out today" value={today.filter((a) => a.checkOutAt).length} sub="Completed visits" />
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/reception/checkin" className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-4 text-sm font-medium hover:border-neon">📷 QR Check-in / Check-out →</Link>
        <Link to="/reception/members" className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-4 text-sm font-medium hover:border-neon">➕ Register new member →</Link>
        <Link to="/reception/renewals" className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-4 text-sm font-medium hover:border-neon">🔁 Renewals ({expiring.length}) →</Link>
        <Link to="/reception/payments" className="rounded-xl border border-white/10 bg-white/[0.04] backdrop-blur-xl p-4 text-sm font-medium hover:border-neon">💳 Record a payment →</Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Today's attendance ({today.length})</h2>
          {today.length === 0 ? <Empty message="Nobody has checked in yet today." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {today.slice(0, 8).map((a) => (
                <li key={a.id} className="flex items-center justify-between py-2">
                  <span>{a.memberName || '—'} <span className="text-gray-500">· {a.membershipId || ''}</span></span>
                  <span className="text-gray-400">
                    In {a.checkInAt ? new Date(a.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                    {a.checkOutAt ? ` · Out ${new Date(a.checkOutAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ' · Still in'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h2 className="text-lg font-semibold">Expiring soon</h2>
          {expiring.length === 0 ? <Empty message="No subscriptions expire in the next 30 days." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {expiring.slice(0, 8).map((s) => (
                <li key={s.id} className="flex items-center justify-between py-2">
                  <span>{s.member?.user?.fullName || '—'} <span className="text-gray-500">· {s.plan?.name || ''}</span></span>
                  <span className="text-amber-300">{formatDate(s.endDate)} ({daysLeft(s.endDate)}d left)</span>
                </li>
              ))}
            </ul>
          )}
          <Link to="/reception/renewals" className="mt-3 inline-block text-sm text-neon-soft hover:underline">View all renewals →</Link>
        </Card>
      </div>
    </div>
  );
}
