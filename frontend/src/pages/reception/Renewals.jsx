// Receptionist renewals — subscriptions expiring within 30 days + Renew button.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Spinner, formatDate, formatINR } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const daysLeft = (end) => (end ? Math.ceil((new Date(end) - Date.now()) / 86400000) : null);
const tone = (left) => (left == null ? 'gray' : left <= 0 ? 'red' : left <= 7 ? 'red' : left <= 14 ? 'amber' : 'blue');

export default function ReceptionRenewals() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [subs, setSubs] = useState([]);
  const [renewing, setRenewing] = useState(null);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/subscriptions?limit=100');
      setSubs(list(data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const renew = async (s) => {
    if (!window.confirm(`Renew ${s.member?.user?.fullName || 'this member'}'s ${s.plan?.name || ''} subscription?`)) return;
    setRenewing(s.id);
    setMsg('');
    try {
      const { data } = await api.post(`/subscriptions/${s.id}/renew`, {});
      setMsg(`Renewed ✓ — new expiry ${formatDate(data.endDate || data.end_date)}`);
      await load();
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setRenewing(null);
    }
  };

  if (loading) return <Spinner label="Loading renewals…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const expiring = subs
    .filter((s) => {
      const left = daysLeft(s.endDate);
      return s.status === 'ACTIVE' && left !== null && left <= 30;
    })
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate));
  const expired = subs
    .filter((s) => s.status === 'EXPIRED' || (s.status === 'ACTIVE' && daysLeft(s.endDate) < 0))
    .sort((a, b) => new Date(a.endDate) - new Date(b.endDate));

  const Row = ({ s }) => (
    <tr className="border-b border-gray-800/60">
      <td className="py-2 font-medium">{s.member?.user?.fullName || '—'}<div className="text-xs text-gray-500">{s.member?.user?.email || ''}</div></td>
      <td>{s.plan?.name || '—'}<div className="text-xs text-gray-500">{formatINR(s.pricePaid ?? s.plan?.price)}</div></td>
      <td>{formatDate(s.startDate)}</td>
      <td>{formatDate(s.endDate)}</td>
      <td><Badge tone={tone(daysLeft(s.endDate))}>{daysLeft(s.endDate) < 0 ? `Expired ${Math.abs(daysLeft(s.endDate))}d ago` : `${daysLeft(s.endDate)}d left`}</Badge></td>
      <td className="text-right"><Button disabled={renewing === s.id} onClick={() => renew(s)}>{renewing === s.id ? 'Renewing…' : 'Renew'}</Button></td>
    </tr>
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Renewals</h1>
      <p className="text-sm text-gray-400">Active subscriptions expiring within 30 days, plus expired ones. Renew extends the subscription from its current end date (per the backend renew endpoint).</p>
      {msg && <p className="text-sm text-gray-300">{msg}</p>}

      <Card>
        <h2 className="text-lg font-semibold">Expiring within 30 days ({expiring.length})</h2>
        {expiring.length === 0 ? <Empty message="No subscriptions expire in the next 30 days." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Member</th><th>Plan</th><th>Start</th><th>Ends</th><th>Left</th><th /></tr></thead>
              <tbody>{expiring.map((s) => <Row key={s.id} s={s} />)}</tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Expired ({expired.length})</h2>
        {expired.length === 0 ? <Empty message="No expired subscriptions." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Member</th><th>Plan</th><th>Start</th><th>Ended</th><th>Status</th><th /></tr></thead>
              <tbody>{expired.map((s) => <Row key={s.id} s={s} />)}</tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
