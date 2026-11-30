// Admin Dashboard — FitManager Pro style: "Welcome Back, Admin!" photo banner
// with NO EXCUSES artwork + date pill, 5 sparkline stat cards, Revenue Overview
// (grouped bar + line), Membership Statistics donut, Recent Payments, Upcoming
// Expiry Alerts. ALL values come from the live API — no sample data.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Badge, Button, Card, Donut, Empty, Spinner, StatCard, formatDate, formatINR } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const list = (d) => (Array.isArray(d) ? d : d?.items || []);

function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
}

const statusTone = { ACTIVE: 'green', EXPIRED: 'red', INACTIVE: 'gray', SUSPENDED: 'amber', CANCELLED: 'red', PENDING: 'amber' };

/* Small outline icons for the stat cards (stroke = currentColor). */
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
  calendar: 'M8 7V3m8 4V3M3 11h18M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
  alert: 'M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01',
};

export default function Dashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totals, setTotals] = useState({ members: 0, active: 0, expired: 0, trainers: 0 });
  const [todayCount, setTodayCount] = useState(0);
  const [todayList, setTodayList] = useState([]);
  const [summary, setSummary] = useState(null);
  const [chart, setChart] = useState([]);
  const [recent, setRecent] = useState([]);
  const [expiring, setExpiring] = useState([]);
  const [payments, setPayments] = useState([]);
  const [membersByMonth, setMembersByMonth] = useState([]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const now = new Date();
        const months = Array.from({ length: 6 }, (_, i) => {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
          return monthKey(d);
        }).reverse();
        const [membersRes, activeRes, expiredRes, trainersRes, todayRes, summaryRes, recentRes, subsRes, paymentsRes, membersAllRes, ...monthRes] =
          await Promise.all([
            api.get('/members', { params: { limit: 1 } }),
            api.get('/members', { params: { status: 'ACTIVE', limit: 1 } }),
            api.get('/members', { params: { status: 'EXPIRED', limit: 1 } }),
            api.get('/trainers', { params: { limit: 1 } }),
            api.get('/attendance/today', { params: { limit: 100 } }),
            api.get('/expenses/summary', { params: { month: monthKey(now) } }),
            api.get('/members', { params: { limit: 5 } }),
            api.get('/subscriptions', { params: { status: 'ACTIVE', limit: 100 } }),
            api.get('/payments', { params: { limit: 5 } }),
            api.get('/members', { params: { limit: 100 } }),
            ...months.map((m) => api.get('/expenses/summary', { params: { month: m } })),
          ]);
        setTotals({
          members: membersRes.data.total || 0,
          active: activeRes.data.total || 0,
          expired: expiredRes.data.total || 0,
          trainers: trainersRes.data.total || 0,
        });
        const todayItems = list(todayRes.data);
        setTodayList(todayItems);
        setTodayCount(todayRes.data.total ?? todayItems.length);
        setSummary(summaryRes.data);
        setRecent(recentRes.data.items || []);
        const in7 = new Date();
        in7.setDate(in7.getDate() + 7);
        setExpiring(
          (subsRes.data.items || []).filter((s) => {
            const end = new Date(s.endDate);
            return end >= new Date() && end <= in7;
          }).sort((a, b) => new Date(a.endDate) - new Date(b.endDate))
        );
        setPayments(list(paymentsRes.data));
        const allMembers = list(membersAllRes.data);
        // Monthly joins for the last 6 months (real data) → cumulative sparkline.
        const joins = months.map((mk) => allMembers.filter((m) => monthKey(new Date(m.joinedAt || m.createdAt || m.user?.createdAt || 0)) === mk).length);
        setMembersByMonth(joins);
        setChart(
          monthRes.map((r, i) => ({
            month: monthLabel(months[i]),
            Revenue: Number(r.data.totalRevenue || 0),
            Expenses: Number(r.data.totalExpenses || 0),
          }))
        );
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const profit = summary ? Number(summary.totalRevenue || 0) - Number(summary.totalExpenses || 0) : 0;
  const activePct = totals.members ? Math.round((totals.active / totals.members) * 100) : 0;
  const pendingCount = Math.max(0, totals.members - totals.active - totals.expired);

  // Cumulative member totals per month → sparkline for Total Members.
  const cumulative = useMemo(() => {
    const out = [];
    let base = Math.max(0, totals.members - membersByMonth.reduce((a, b) => a + b, 0));
    membersByMonth.forEach((j) => { base += j; out.push(base); });
    return out.length ? out : [totals.members];
  }, [membersByMonth, totals.members]);

  // Intraday check-in curve (6AM–11PM buckets) → sparkline for Today's Attendance.
  const hourly = useMemo(() => {
    const buckets = Array(8).fill(0);
    todayList.forEach((a) => {
      const h = new Date(a.checkInAt || a.createdAt).getHours();
      const idx = Math.min(7, Math.max(0, Math.floor((h - 6) / 2)));
      buckets[idx] += 1;
    });
    return buckets;
  }, [todayList]);

  const revenueSpark = chart.map((c) => c.Revenue);
  const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  if (loading) return <Spinner label="Loading dashboard…" />;
  return (
    <div className="space-y-5">
      {/* Welcome banner — athlete photo + NO EXCUSES + date pill */}
      <div className="glass relative overflow-hidden">
        <img src="/images/admin-hero.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-[70%_20%] opacity-60" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/55 to-black/15" />
        <div className="relative flex flex-wrap items-start justify-between gap-4 p-6 md:p-7">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
              Welcome Back, <span className="text-neon neon-glow">{user?.fullName?.split(' ')[0] || 'Admin'}!</span>
            </h1>
            <p className="mt-1.5 text-sm text-gray-300">Manage your gym business efficiently</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/admin/members"><Button>View members</Button></Link>
              <Link to="/admin/payments"><Button variant="secondary">Record payment</Button></Link>
            </div>
          </div>
          <div className="flex flex-col items-end gap-3">
            <span className="rounded-full border border-neon/50 bg-black/50 px-3 py-1.5 text-xs font-semibold text-neon-soft backdrop-blur">{dateStr}</span>
            <div className="text-right font-black italic leading-none">
              <div className="text-4xl text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.8)]">NO</div>
              <div className="text-4xl text-neon drop-shadow-[0_0_16px_rgba(57,255,20,0.6)]">EXCUSES</div>
            </div>
          </div>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      {/* 5 stat cards with sparklines */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-5">
        <StatCard label="Total Members" value={totals.members} icon={<SIcon d={IC.users} />} spark={cumulative} sub={`${totals.trainers} trainers on the team`} />
        <StatCard label="Active Members" value={totals.active} accent="text-sky-400" icon={<SIcon d={IC.check} />} spark={cumulative.map((v) => Math.round(v * (activePct / 100 || 0)))} sub={`${activePct}% of all members`} />
        <StatCard label="Expired Memberships" value={totals.expired} accent="text-amber-400" icon={<SIcon d={IC.clock} />} spark={membersByMonth} sub="Joined per month, last 6 mo" />
        <StatCard label="Monthly Revenue" value={formatINR(summary?.totalRevenue)} accent="text-fuchsia-300" icon={<SIcon d={IC.money} />} spark={revenueSpark} sub={`${summary?.paymentCount || 0} payments this month`} />
        <StatCard label="Today's Attendance" value={todayCount} accent="text-teal-300" icon={<SIcon d={IC.calendar} />} spark={hourly} sub="Check-ins through the day" />
      </div>

      {/* Charts row */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Revenue Overview</h2>
            <div className="flex items-center gap-3 text-xs text-gray-400">
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-neon" />Revenue</span>
              <span><span className="mr-1 inline-block h-2.5 w-2.5 rounded-full bg-gray-500" />Expenses</span>
            </div>
          </div>
          {chart.length === 0 ? (
            <Empty message="No finance data yet." />
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" vertical={false} />
                  <XAxis dataKey="month" stroke="#9ca3af" fontSize={12} />
                  <YAxis stroke="#9ca3af" fontSize={12} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 10 }}
                    formatter={(v) => formatINR(v)}
                  />
                  <Legend />
                  <Bar dataKey="Revenue" fill="#39FF14" radius={[5, 5, 0, 0]} maxBarSize={34} />
                  <Bar dataKey="Expenses" fill="#6b7280" radius={[5, 5, 0, 0]} maxBarSize={34} />
                  <Line type="monotone" dataKey="Revenue" stroke="#a3e635" strokeWidth={2.5} dot={{ r: 3, fill: '#a3e635' }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
          {summary && (
            <div className="mt-3 flex flex-wrap gap-4 text-sm">
              <span className="text-gray-300">Expenses: <b className="text-gray-100">{formatINR(summary.totalExpenses)}</b></span>
              <span className="text-gray-300">Profit: <b className={profit >= 0 ? 'text-emerald-400' : 'text-red-400'}>{formatINR(profit)}</b></span>
              <span className="text-gray-400">{summary.expenseCount || 0} expense entries</span>
            </div>
          )}
        </Card>

        <Card>
          <h2 className="text-base font-bold">Membership Statistics</h2>
          <div className="mt-4 flex items-center justify-center">
            <Donut value={activePct} size={160} stroke={18} centerTop={`${activePct}%`} centerBottom="Active" />
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            <li className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-neon" />Active</span><b>{totals.active.toLocaleString('en-IN')}</b></li>
            <li className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" />Expired</span><b>{totals.expired.toLocaleString('en-IN')}</b></li>
            <li className="flex items-center justify-between"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" />Other / pending</span><b>{pendingCount.toLocaleString('en-IN')}</b></li>
          </ul>
        </Card>
      </div>

      {/* Payments + expiry */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Recent Payments</h2>
            <Link to="/admin/payments" className="text-sm font-medium text-neon-soft hover:text-neon-light">View All →</Link>
          </div>
          {payments.length === 0 ? (
            <Empty message="No payments yet." />
          ) : (
            <ul className="mt-3 divide-y divide-gray-800">
              {payments.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex items-center gap-3">
                    <Avatar name={p.member?.user?.fullName || p.memberName || 'M'} />
                    <div>
                      <div className="text-sm font-medium">{p.member?.user?.fullName || p.memberName || '—'}</div>
                      <div className="text-xs text-gray-400">{p.subscription?.plan?.name || p.planName || p.method || 'Payment'}{p.createdAt ? ` · ${new Date(p.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}</div>
                    </div>
                  </div>
                  <span className="text-sm font-bold text-neon-soft">{formatINR(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Upcoming Expiry Alerts</h2>
            <Link to="/admin/subscriptions" className="text-sm font-medium text-neon-soft hover:text-neon-light">View All →</Link>
          </div>
          {expiring.length === 0 ? (
            <Empty message="No subscriptions expiring in the next 7 days." />
          ) : (
            <ul className="mt-3 divide-y divide-gray-800">
              {expiring.map((s) => {
                const days = Math.max(0, Math.ceil((new Date(s.endDate) - Date.now()) / 86400000));
                return (
                  <li key={s.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-red-900/50 text-amber-300"><SIcon d={IC.alert} /></span>
                      <div>
                        <div className="text-sm font-medium">{s.member?.user?.fullName || `Member #${s.memberId}`}</div>
                        <div className="text-xs text-gray-400">{s.plan?.name || '—'} · ends {formatDate(s.endDate)}</div>
                      </div>
                    </div>
                    <Badge tone="amber">Expires in {days}d</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">Recent Members</h2>
          <Link to="/admin/members" className="text-sm font-medium text-neon-soft hover:text-neon-light">View all →</Link>
        </div>
        {recent.length === 0 ? (
          <Empty message="No members yet. Add the first member from the Members page." />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase tracking-wide text-gray-400">
                  <th className="py-2 pr-3 font-medium">Member</th>
                  <th className="py-2 pr-3 font-medium">Membership ID</th>
                  <th className="py-2 pr-3 font-medium">Phone</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((m) => (
                  <tr key={m.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.user?.fullName || '?'} />
                        <span className="font-medium">{m.user?.fullName || '—'}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-300">{m.membershipId}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{m.user?.phone || '—'}</td>
                    <td className="py-2.5 pr-3"><Badge tone={statusTone[m.status] || 'gray'}>{m.status}</Badge></td>
                    <td className="py-2.5 text-gray-300">{formatDate(m.joinedAt)}</td>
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
