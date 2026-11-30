// Admin Reports — monthly finance summary, membership renewal stats,
// today's attendance count.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Card, Empty, Field, Spinner, StatCard, formatDate, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const statusTone = { ACTIVE: 'green', EXPIRED: 'red', CANCELLED: 'red', PENDING: 'amber' };

function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(key) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

export default function Reports() {
  const [month, setMonth] = useState(monthKey(new Date()));
  const [summary, setSummary] = useState(null);
  const [subStats, setSubStats] = useState(null); // {byStatus, total, expiringSoon}
  const [todayAttendance, setTodayAttendance] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      setLoading(true);
      setError('');
      try {
        const [sumRes, subsRes, attRes] = await Promise.all([
          api.get('/expenses/summary', { params: { month } }),
          api.get('/subscriptions', { params: { limit: 100 } }),
          api.get('/attendance/today', { params: { limit: 1 } }),
        ]);
        setSummary(sumRes.data);
        const subs = subsRes.data.items || [];
        const byStatus = {};
        subs.forEach((s) => { byStatus[s.status] = (byStatus[s.status] || 0) + 1; });
        const in7 = new Date();
        in7.setDate(in7.getDate() + 7);
        setSubStats({
          byStatus,
          total: subsRes.data.total || subs.length,
          expiringSoon: subs.filter((s) => s.status === 'ACTIVE' && new Date(s.endDate) >= new Date() && new Date(s.endDate) <= in7).length,
          fetched: subs.length,
          truncated: (subsRes.data.total || 0) > subs.length,
        });
        setTodayAttendance({ total: attRes.data.total || 0, date: attRes.data.date });
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [month]);

  const profit = summary ? Number(summary.totalRevenue || 0) - Number(summary.totalExpenses || 0) : 0;

  return (
    <div>
      <h1 className="text-2xl font-bold">Reports</h1>
      <p className="mt-1 text-sm text-gray-400">Monthly finance, membership and attendance overview.</p>
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <Field label="Report month">
          <input type="month" className={inputCls} value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
        <span className="pb-2 text-sm text-gray-400">{monthLabel(month)}</span>
      </div>

      {loading ? <Spinner label="Loading report…" /> : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard label="Revenue" value={formatINR(summary?.totalRevenue)} sub={`${summary?.paymentCount || 0} completed payments`} accent="text-emerald-400" />
            <StatCard label="Expenses" value={formatINR(summary?.totalExpenses)} sub={`${summary?.expenseCount || 0} expense entries`} accent="text-red-400" />
            <StatCard label="Profit" value={formatINR(profit)} accent={profit >= 0 ? 'text-emerald-400' : 'text-red-400'} />
            <StatCard label="Today's attendance" value={todayAttendance?.total ?? 0} sub={todayAttendance?.date ? formatDate(todayAttendance.date) : ''} accent="text-amber-400" />
          </div>

          <div className="mt-5 grid gap-4 lg:grid-cols-2">
            <Card>
              <h2 className="text-base font-semibold">Memberships by status</h2>
              {subStats && Object.keys(subStats.byStatus).length === 0 ? (
                <Empty message="No subscriptions found." />
              ) : (
                <ul className="mt-4 space-y-3">
                  {subStats && Object.entries(subStats.byStatus).map(([st, count]) => (
                    <li key={st} className="flex items-center justify-between text-sm">
                      <Badge tone={statusTone[st] || 'gray'}>{st}</Badge>
                      <span className="font-medium">{count}</span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between border-t border-gray-800 pt-3 text-sm">
                    <span className="text-gray-300">Expiring within 7 days</span>
                    <span className="font-medium text-amber-400">{subStats?.expiringSoon || 0}</span>
                  </li>
                  <li className="flex items-center justify-between text-sm">
                    <span className="text-gray-300">Total subscriptions</span>
                    <span className="font-medium">{subStats?.total || 0}</span>
                  </li>
                </ul>
              )}
              {subStats?.truncated && (
                <p className="mt-3 text-xs text-gray-500">
                  Counts are based on the latest {subStats.fetched} subscriptions (API returns at most 100 per request).
                </p>
              )}
            </Card>

            <Card>
              <h2 className="text-base font-semibold">Attendance</h2>
              <p className="mt-3 text-sm text-gray-300">
                <b className="text-2xl text-neon-soft">{todayAttendance?.total ?? 0}</b> members checked in today
                {todayAttendance?.date ? ` (${formatDate(todayAttendance.date)})` : ''}.
              </p>
              <p className="mt-3 text-sm text-gray-400">
                Note: the attendance API only exposes a single day per request (or today&apos;s total), so a full
                month-by-month attendance breakdown isn&apos;t available here — use the Attendance page with a date
                filter to review any specific day.
              </p>
              <h3 className="mt-5 text-sm font-semibold">Finance detail — {monthLabel(month)}</h3>
              <dl className="mt-2 space-y-2 text-sm">
                <div className="flex justify-between"><dt className="text-gray-400">Completed payments</dt><dd>{summary?.paymentCount || 0}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-400">Expense entries</dt><dd>{summary?.expenseCount || 0}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-400">Average payment</dt><dd>{summary?.paymentCount ? formatINR(Number(summary.totalRevenue || 0) / summary.paymentCount) : '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-gray-400">Profit margin</dt><dd>{summary?.totalRevenue ? `${Math.round((profit / Number(summary.totalRevenue)) * 100)}%` : '—'}</dd></div>
              </dl>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
