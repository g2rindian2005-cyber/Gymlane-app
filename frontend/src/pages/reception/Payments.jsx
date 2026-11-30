// Receptionist payments — record a payment + today's payments table.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, formatINR, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const METHODS = ['CASH', 'UPI', 'CARD', 'ONLINE_TEST'];
const todayStr = () => new Date().toISOString().slice(0, 10);
const isToday = (d) => d && new Date(d).toDateString() === new Date().toDateString();

export default function ReceptionPayments() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [members, setMembers] = useState([]);
  const [subs, setSubs] = useState([]);
  const [todayPayments, setTodayPayments] = useState([]);
  const [form, setForm] = useState({ memberId: '', amount: '', method: 'CASH', subscriptionId: '', transactionRef: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const loadToday = async () => {
    try {
      const { data } = await api.get(`/payments?from=${todayStr()}&to=${todayStr()}&limit=100`);
      const rows = list(data).filter((p) => isToday(p.createdAt));
      setTodayPayments(rows);
    } catch (e) {
      setError(errMsg(e));
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/members?limit=100');
        setMembers(list(data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
      await loadToday();
    })();
  }, []);

  useEffect(() => {
    if (!form.memberId) { setSubs([]); return; }
    (async () => {
      try {
        const { data } = await api.get(`/subscriptions?memberId=${form.memberId}&limit=50`);
        setSubs(list(data));
      } catch { setSubs([]); }
    })();
  }, [form.memberId]);

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setSaving(true);
    try {
      await api.post('/payments', {
        memberId: Number(form.memberId),
        amount: Number(form.amount),
        method: form.method,
        subscriptionId: form.subscriptionId ? Number(form.subscriptionId) : undefined,
        transactionRef: form.transactionRef || undefined,
        notes: form.notes || undefined,
      });
      setMsg('Payment recorded ✓');
      setForm({ memberId: '', amount: '', method: 'CASH', subscriptionId: '', transactionRef: '', notes: '' });
      await loadToday();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading payments…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const totalToday = todayPayments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Payments</h1>

      <Card>
        <h2 className="text-lg font-semibold">Record a payment</h2>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Member">
            <select className={inputCls} required value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value, subscriptionId: '' })}>
              <option value="">— Select member —</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.user?.fullName || m.membershipId} ({m.membershipId})</option>)}
            </select>
          </Field>
          <Field label="Amount (₹)"><input type="number" min="1" step="0.01" className={inputCls} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="e.g. 1500" /></Field>
          <Field label="Method">
            <select className={inputCls} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
              {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Field>
          <Field label="Subscription (optional)">
            <select className={inputCls} value={form.subscriptionId} onChange={(e) => setForm({ ...form, subscriptionId: e.target.value })}>
              <option value="">— None —</option>
              {subs.map((s) => <option key={s.id} value={s.id}>{s.plan?.name || 'Plan'} · {formatDate(s.startDate)} → {formatDate(s.endDate)} ({s.status})</option>)}
            </select>
          </Field>
          <Field label="Transaction ref (UPI / card)"><input className={inputCls} value={form.transactionRef} onChange={(e) => setForm({ ...form, transactionRef: e.target.value })} placeholder="Optional" /></Field>
          <Field label="Notes"><input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional" /></Field>
          <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? 'Recording…' : 'Record payment'}</Button></div>
        </form>
        {msg && <p className="mt-3 text-sm text-gray-300">{msg}</p>}
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Today's payments ({todayPayments.length})</h2>
          <span className="text-sm font-semibold text-neon-soft">Total: {formatINR(totalToday)}</span>
        </div>
        {todayPayments.length === 0 ? <Empty message="No payments recorded today yet." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Time</th><th>Member</th><th>Amount</th><th>Method</th><th>Status</th><th>Ref</th></tr></thead>
              <tbody>
                {todayPayments.map((p) => (
                  <tr key={p.id} className="border-b border-gray-800/60">
                    <td className="py-2">{p.createdAt ? new Date(p.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                    <td className="font-medium">{p.member?.user?.fullName || p.memberName || `Member #${p.memberId}`}</td>
                    <td className="font-medium">{formatINR(p.amount)}</td>
                    <td>{p.method || '—'}</td>
                    <td><Badge tone={p.status === 'COMPLETED' || p.status === 'PAID' ? 'green' : p.status === 'PENDING' ? 'amber' : 'gray'}>{p.status || '—'}</Badge></td>
                    <td className="font-mono text-xs">{p.transactionRef || '—'}</td>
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
