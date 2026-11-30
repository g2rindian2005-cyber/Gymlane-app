// Admin Dashboard — overview stats, revenue vs expenses chart, recent members,
// expiring subscriptions.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Spinner, StatCard, formatDate, formatINR } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

const statusTone = { ACTIVE: 'green', EXPIRED: 'red', INACTIVE: 'gray', SUSPENDED: 'amber', CANCELLED: 'red', PENDING: 'amber' };

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [totals, setTotals] = useState({ members: 0, active: 0, expired: 0, trainers: 0 });
  const [todayCount, setTodayCount] = useState(0);
  const [summary, setSummary] = useState(null);
  const [chart, setChart] = useState([]);
  const [recent, setRecent] = useState([]);
  const [expiring, setExpiring] = useState([]);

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
        const [membersRes, activeRes, expiredRes, trainersRes, todayRes, summaryRes, recentRes, subsRes, ...monthRes] =
          await Promise.all([
            api.get('/members', { params: { limit: 1 } }),
            api.get('/members', { params: { status: 'ACTIVE', limit: 1 } }),
            api.get('/members', { params: { status: 'EXPIRED', limit: 1 } }),
            api.get('/trainers', { params: { limit: 1 } }),
            api.get('/attendance/today', { params: { limit: 1 } }),
            api.get('/expenses/summary', { params: { month: monthKey(now) } }),
            api.get('/members', { params: { limit: 5 } }),
            api.get('/subscriptions', { params: { status: 'ACTIVE', limit: 100 } }),
            ...months.map((m) => api.get('/expenses/summary', { params: { month: m } })),
          ]);
        setTotals({
          members: membersRes.data.total || 0,
          active: activeRes.data.total || 0,
          expired: expiredRes.data.total || 0,
          trainers: trainersRes.data.total || 0,
        });
        setTodayCount(todayRes.data.total || 0);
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

  if (loading) return <Spinner label="Loading dashboard…" />;
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <span className="text-sm text-gray-400">{formatDate(new Date())}</span>
      </div>
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total Members" value={totals.members} />
        <StatCard label="Active Members" value={totals.active} accent="text-emerald-400" />
        <StatCard label="Expired" value={totals.expired} accent="text-red-400" />
        <StatCard label="Trainers" value={totals.trainers} accent="text-blue-400" />
        <StatCard label="Today's Attendance" value={todayCount} accent="text-amber-400" />
        <StatCard label="Revenue (this month)" value={formatINR(summary?.totalRevenue)} sub={`${summary?.paymentCount || 0} payments`} />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-base font-semibold">Revenue vs Expenses — last 6 months</h2>
          <p className="mt-0.5 text-xs text-gray-400">Monthly totals from the finance summary endpoint.</p>
          {chart.length === 0 ? (
            <Empty message="No finance data yet." />
          ) : (
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                  <XAxis dataKey="month" stroke="#9ca3af" fontSize={12} />
                  <YAxis stroke="#9ca3af" fontSize={12} tickFormatter={(v) => `₹${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 8 }}
                    formatter={(v) => formatINR(v)}
                  />
                  <Legend />
                  <Bar dataKey="Revenue" fill="#39FF14" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Expenses" fill="#6b7280" radius={[4, 4, 0, 0]} />
                </BarChart>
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
          <h2 className="text-base font-semibold">Expiring within 7 days</h2>
          {expiring.length === 0 ? (
            <Empty message="No subscriptions expiring in the next 7 days." />
          ) : (
            <ul className="mt-3 space-y-3">
              {expiring.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 border-b border-gray-800 pb-3 last:border-0 last:pb-0">
                  <div>
                    <div className="text-sm font-medium">{s.member?.user?.fullName || `Member #${s.memberId}`}</div>
                    <div className="text-xs text-gray-400">{s.plan?.name || '—'} · ends {formatDate(s.endDate)}</div>
                  </div>
                  <Badge tone="amber">Expiring</Badge>
                </li>
              ))}
            </ul>
          )}
          <Link to="/admin/subscriptions">
            <Button variant="secondary" className="mt-4 w-full">View all subscriptions</Button>
          </Link>
        </Card>
      </div>

      <Card className="mt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Recent Members</h2>
          <Link to="/admin/members" className="text-sm text-neon-soft hover:text-neon-light">View all →</Link>
        </div>
        {recent.length === 0 ? (
          <Empty message="No members yet. Add the first member from the Members page." />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Membership ID</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Joined</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((m) => (
                  <tr key={m.id} className="border-b border-gray-800/60 last:border-0">
                    <td className="py-2.5 pr-3 font-medium">{m.user?.fullName || '—'}</td>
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
