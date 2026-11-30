// Admin Attendance — today's attendance table with date + member filters.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const todayKey = () => new Date().toISOString().slice(0, 10);

function timeOf(d) {
  if (!d) return '—';
  return new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

export default function Attendance() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [date, setDate] = useState(todayKey());
  const [memberId, setMemberId] = useState('');
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load(p = 1, d = date, m = memberId) {
    setLoading(true);
    setError('');
    try {
      const params = { page: p, limit: 10 };
      if (m) params.memberId = m;
      if (d) params.date = d;
      const { data } = await api.get('/attendance', { params });
      setItems(data.items || []);
      setTotal(data.total || 0);
      setPage(data.page || p);
      setPages(data.pages || 1);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    api.get('/members', { params: { limit: 100 } })
      .then(({ data }) => setMembers(data.items || []))
      .catch(() => {});
  }, []);

  useEffect(() => { load(1, date, memberId); }, [date, memberId]); // eslint-disable-line react-hooks/exhaustive-deps

  const isToday = date === todayKey();

  return (
    <div>
      <h1 className="text-2xl font-bold">Attendance</h1>
      <p className="mt-1 text-sm text-gray-400">
        {isToday ? "Who has checked in today." : `Check-ins on ${formatDate(date)}.`} Members check in by scanning their QR code at reception.
      </p>
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Member">
            <select className={`${inputCls} w-64`} value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">All members</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.user?.fullName} ({m.membershipId})</option>
              ))}
            </select>
          </Field>
          {!isToday && (
            <Button variant="secondary" onClick={() => setDate(todayKey())}>Back to today</Button>
          )}
          <span className="ml-auto self-center text-sm text-gray-400">{total} check-in{total === 1 ? '' : 's'}</span>
        </div>

        {loading ? <Spinner label="Loading attendance…" /> : items.length === 0 ? (
          <Empty message={isToday ? 'Nobody has checked in yet today.' : 'No check-ins on this date.'} />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Membership ID</th>
                  <th className="py-2 pr-3">Check-in</th>
                  <th className="py-2 pr-3">Check-out</th>
                  <th className="py-2 pr-3">Source</th>
                  <th className="py-2 pr-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((a) => (
                  <tr key={a.id} className="border-b border-gray-800/60 last:border-0">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{a.memberName || '—'}</div>
                      <div className="text-xs text-gray-400">{a.memberEmail || ''}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-300">{a.membershipId || '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{timeOf(a.checkInAt)}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{a.checkOutAt ? timeOf(a.checkOutAt) : '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{a.source || 'QR'}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={a.checkOutAt ? 'gray' : 'green'}>{a.checkOutAt ? 'Checked out' : 'In gym'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1, date, memberId)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1, date, memberId)}>Next →</Button>
        </div>
      </Card>
    </div>
  );
}
