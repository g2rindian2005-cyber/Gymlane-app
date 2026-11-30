// Receptionist attendance — full table with date + member filters.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Card, Empty, Field, Spinner, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—');
const todayStr = () => new Date().toISOString().slice(0, 10);

export default function ReceptionAttendance() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);
  const [date, setDate] = useState(todayStr());
  const [search, setSearch] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/attendance?limit=100');
        setRows(list(data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading attendance…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const filtered = rows.filter((a) => {
    if (date) {
      const d = a.checkInAt ? new Date(a.checkInAt).toISOString().slice(0, 10) : '';
      if (d !== date) return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (a.memberName || '').toLowerCase().includes(q) || (a.membershipId || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Attendance</h1>
      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Search member">
            <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or membership ID…" />
          </Field>
          <div className="flex items-end">
            <button onClick={() => { setDate(''); setSearch(''); }} className="text-sm text-neon-soft hover:underline">Clear filters</button>
          </div>
        </div>
        <p className="mt-3 text-sm text-gray-400">
          Showing {filtered.length} of {rows.length} records (latest 100 fetched).
        </p>
        {filtered.length === 0 ? <Empty message="No attendance records match these filters." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Date</th><th>Member</th><th>Membership ID</th><th>Check-in</th><th>Check-out</th><th>Source</th></tr></thead>
              <tbody>
                {filtered.map((a) => (
                  <tr key={a.id} className="border-b border-gray-800/60">
                    <td className="py-2">{formatDate(a.checkInAt)}</td>
                    <td className="font-medium">{a.memberName || '—'}</td>
                    <td className="font-mono text-xs">{a.membershipId || '—'}</td>
                    <td>{fmtTime(a.checkInAt)}</td>
                    <td>{a.checkOutAt ? fmtTime(a.checkOutAt) : <span className="text-emerald-400">Still in</span>}</td>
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
