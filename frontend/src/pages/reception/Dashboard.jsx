// Receptionist dashboard — today's attendance, new members, expiring soon, quick actions.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../api/client';
import QrScanner from '../../components/QrScanner';
import { Avatar, Badge, Button, Card, Empty, PageHeader, Spinner, StatCard, formatDate, formatINR } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const isToday = (d) => d && new Date(d).toDateString() === new Date().toDateString();
const daysLeft = (end) => (end ? Math.ceil((new Date(end) - Date.now()) / 86400000) : null);

function SIcon({ d }) {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const IC = {
  users: 'M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.87M15.5 3.13a4 4 0 010 7.75',
  check: 'M20 6L9 17l-5-5',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  money: 'M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
};

export default function ReceptionDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [today, setToday] = useState([]);
  const [members, setMembers] = useState([]);
  const [subs, setSubs] = useState([]);
  const [todayPayments, setTodayPayments] = useState([]);
  // QR scanner (embedded, real — posts to /attendance/check-in on scan).
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanKey, setScanKey] = useState(0);
  const [scanResult, setScanResult] = useState(null);
  const [scanError, setScanError] = useState('');

  const loadToday = async () => {
    try {
      const { data } = await api.get('/attendance/today');
      setToday(list(data));
    } catch { /* keep previous list on refresh failure */ }
  };

  useEffect(() => {
    (async () => {
      try {
        const [t, m, s, p] = await Promise.all([
          api.get('/attendance/today'),
          api.get('/members?limit=100'),
          api.get('/subscriptions?limit=100'),
          api.get('/payments?limit=100'),
        ]);
        setToday(list(t.data));
        setMembers(list(m.data));
        setSubs(list(s.data));
        setTodayPayments(list(p.data).filter((pay) => isToday(pay.createdAt)));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleScan = async (token) => {
    setScanError('');
    setScanResult(null);
    try {
      const { data } = await api.post('/attendance/check-in', { token });
      setScanResult(data);
      loadToday();
    } catch (e) {
      setScanError(errMsg(e));
    }
  };

  // Today's attendance bucketed by hour (6:00–22:00) for the area chart.
  // NOTE: must stay above the early returns — hooks cannot run conditionally.
  const hourly = useMemo(() => {
    const hours = Array.from({ length: 17 }, (_, i) => ({ hour: `${6 + i}:00`, checkins: 0 }));
    today.forEach((a) => {
      const h = new Date(a.checkInAt || a.createdAt).getHours();
      if (h >= 6 && h <= 22) hours[h - 6].checkins += 1;
    });
    return hours;
  }, [today]);

  if (loading) return <Spinner label="Loading reception dashboard…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const newToday = members.filter((m) => isToday(m.createdAt || m.user?.createdAt));
  const expiring = subs.filter((s) => {
    const left = daysLeft(s.endDate);
    return s.status === 'ACTIVE' && left !== null && left >= 0 && left <= 30;
  }).sort((a, b) => new Date(a.endDate) - new Date(b.endDate));
  const checkedInNow = today.filter((a) => a.checkInAt && !a.checkOutAt).length;
  const totalPaymentsToday = todayPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  const recentMembers = [...members].sort((a, b) => new Date(b.createdAt || b.user?.createdAt || 0) - new Date(a.createdAt || a.user?.createdAt || 0)).slice(0, 5);
  const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="space-y-5">
      <PageHeader
        title="Receptionist Dashboard"
        subtitle="Quick operations & member management"
        actions={(
          <span className="rounded-full border border-neon/50 bg-black/50 px-3 py-1.5 text-xs font-semibold text-neon-soft">{dateStr}</span>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="New Registrations" value={newToday.length} icon={<SIcon d={IC.users} />} sub={`today · ${members.length} total members`} />
        <StatCard label="Check-ins Today" value={today.length} accent="text-sky-400" icon={<SIcon d={IC.check} />} sub={`${checkedInNow} currently in the gym`} />
        <StatCard label="Pending Renewals" value={expiring.length} accent={expiring.length ? 'text-amber-400' : 'text-emerald-400'} icon={<SIcon d={IC.clock} />} sub="Expiring within 30 days" />
        <StatCard label="Total Payments" value={formatINR(totalPaymentsToday)} accent="text-fuchsia-300" icon={<SIcon d={IC.money} />} sub={`${todayPayments.length} payments today`} />
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Link to="/reception/checkin" className="glass glass-hover p-4 text-sm font-medium">QR Check-in / Check-out →</Link>
        <Link to="/reception/members" className="glass glass-hover p-4 text-sm font-medium">Register new member →</Link>
        <Link to="/reception/renewals" className="glass glass-hover p-4 text-sm font-medium">Renewals ({expiring.length}) →</Link>
        <Link to="/reception/payments" className="glass glass-hover p-4 text-sm font-medium">Record a payment →</Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* QR scanner — real QrScanner component, mounted on demand */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">QR Check-in</h2>
            <Link to="/reception/checkin" className="text-sm font-medium text-neon-soft hover:text-neon-light">Full check-in page →</Link>
          </div>
          {scanResult ? (
            <div className="mt-4 rounded-xl border border-emerald-800 bg-emerald-900/30 p-4">
              <Badge tone="green">Checked in</Badge>
              <p className="mt-3 text-lg font-semibold text-gray-100">{scanResult.memberName || '—'}</p>
              <p className="text-sm text-gray-300">Membership ID: {scanResult.membershipId || '—'}</p>
              <Button variant="secondary" className="mt-4" onClick={() => { setScanResult(null); setScanKey((k) => k + 1); }}>Scan next member</Button>
            </div>
          ) : scannerOpen ? (
            <div className="mt-4">
              <QrScanner key={scanKey} onScan={handleScan} onError={setScanError} />
              <Button variant="secondary" className="mt-3" onClick={() => setScannerOpen(false)}>Close scanner</Button>
            </div>
          ) : (
            <div className="mt-4">
              <p className="text-sm text-gray-400">Scan a member&apos;s QR code with the camera to check them in instantly.</p>
              <Button className="mt-3" onClick={() => { setScanError(''); setScannerOpen(true); }}>Open QR scanner</Button>
            </div>
          )}
          {scanError && <p className="mt-3 text-sm text-red-400">{scanError}</p>}
        </Card>

        {/* Today's Attendance area chart */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Today&apos;s Attendance</h2>
            <Badge tone="orange">{today.length} check-ins</Badge>
          </div>
          {today.length === 0 ? <Empty message="Nobody has checked in yet today." /> : (
            <div className="mt-4 h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={hourly}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                  <XAxis dataKey="hour" stroke="#9ca3af" fontSize={11} interval={2} />
                  <YAxis stroke="#9ca3af" fontSize={11} allowDecimals={false} />
                  <Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 10 }} labelStyle={{ color: '#f5f5f5' }} />
                  <Area type="monotone" dataKey="checkins" name="Check-ins" stroke="#39ff14" strokeWidth={2} fill="#39ff14" fillOpacity={0.25} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
          <p className="mt-2 text-xs text-gray-500">Check-ins per hour, 6:00–22:00 · {checkedInNow} still in the gym</p>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Today's attendance list */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Today&apos;s Attendance ({today.length})</h2>
            <Link to="/reception/attendance" className="text-sm font-medium text-neon-soft hover:text-neon-light">View all →</Link>
          </div>
          {today.length === 0 ? <Empty message="Nobody has checked in yet today." /> : (
            <ul className="mt-3 divide-y divide-gray-800">
              {today.slice(0, 8).map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={a.memberName || '?'} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{a.memberName || '—'}</div>
                      <div className="text-xs text-gray-400">{a.membershipId || ''}</div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-gray-400">
                    In {a.checkInAt ? new Date(a.checkInAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}
                    {a.checkOutAt ? ` · Out ${new Date(a.checkOutAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ' · Still in'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        {/* Recent Members */}
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Recent Members</h2>
            <Link to="/reception/members" className="text-sm font-medium text-neon-soft hover:text-neon-light">View all →</Link>
          </div>
          {recentMembers.length === 0 ? <Empty message="No members yet." /> : (
            <ul className="mt-3 divide-y divide-gray-800">
              {recentMembers.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={m.user?.fullName || '?'} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{m.user?.fullName || '—'}</div>
                      <div className="text-xs text-gray-400">{m.membershipId}{m.user?.phone ? ` · ${m.user.phone}` : ''}</div>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <Badge tone={m.status === 'ACTIVE' ? 'green' : m.status === 'EXPIRED' ? 'red' : 'gray'}>{m.status || '—'}</Badge>
                    <div className="mt-1 text-xs text-gray-400">{formatDate(m.createdAt || m.user?.createdAt)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Expiring soon */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Expiring soon</h2>
          <Link to="/reception/renewals" className="text-sm font-medium text-neon-soft hover:text-neon-light">View all renewals →</Link>
        </div>
        {expiring.length === 0 ? <Empty message="No subscriptions expire in the next 30 days." /> : (
          <ul className="mt-3 divide-y divide-gray-800">
            {expiring.slice(0, 8).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={s.member?.user?.fullName || '?'} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{s.member?.user?.fullName || '—'}</div>
                    <div className="text-xs text-gray-400">{s.plan?.name || ''}</div>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-medium text-amber-300">{formatDate(s.endDate)} ({daysLeft(s.endDate)}d left)</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
