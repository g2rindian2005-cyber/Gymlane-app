// Receptionist attendance — full table with date + member filters.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Card, Empty, Field, PageHeader, Spinner, Table, formatDate, inputCls } from '../../components/ui';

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
      <PageHeader title="Attendance" subtitle="Full attendance history — filter by date or member." />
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
          <Table headers={['Date', 'Member', 'Membership ID', 'Check-in', 'Check-out', 'Source']}>
            {filtered.map((a) => (
              <tr key={a.id} className="border-b border-gray-800/60">
                <td className="py-2 pr-3">{formatDate(a.checkInAt)}</td>
                <td className="py-2 pr-3 font-medium">{a.memberName || '—'}</td>
                <td className="py-2 pr-3 font-mono text-xs">{a.membershipId || '—'}</td>
                <td className="py-2 pr-3">{fmtTime(a.checkInAt)}</td>
                <td className="py-2 pr-3">{a.checkOutAt ? fmtTime(a.checkOutAt) : <span className="text-emerald-400">Still in</span>}</td>
                <td className="py-2">{a.source || '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
