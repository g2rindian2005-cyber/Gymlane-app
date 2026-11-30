// Admin Payments — table, record-payment form, refunds.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const statusTone = { COMPLETED: 'green', PENDING: 'amber', FAILED: 'red', REFUNDED: 'amber' };
const METHODS = ['CASH', 'UPI', 'CARD', 'ONLINE_TEST'];

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-gray-800 bg-gray-900 p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-gray-400 hover:bg-gray-800 hover:text-white">✕</button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export default function Payments() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [members, setMembers] = useState([]);
  const [subs, setSubs] = useState([]);
  const [form, setForm] = useState({ memberId: '', amount: '', method: 'CASH', subscriptionId: '', transactionRef: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [refundTarget, setRefundTarget] = useState(null);

  async function load(p = 1) {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/payments', { params: { page: p, limit: 10 } });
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

  useEffect(() => { load(1); }, []);

  async function openForm() {
    setShowForm(true);
    try {
      const { data } = await api.get('/members', { params: { limit: 100 } });
      setMembers(data.items || []);
    } catch (e) { setError(errMsg(e)); }
  }

  async function onMemberChange(memberId) {
    setForm((f) => ({ ...f, memberId, subscriptionId: '' }));
    if (!memberId) { setSubs([]); return; }
    try {
      const { data } = await api.get('/subscriptions', { params: { memberId, limit: 50 } });
      setSubs(data.items || []);
    } catch (e) { setError(errMsg(e)); }
  }

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      const payload = {
        memberId: Number(form.memberId),
        amount: Number(form.amount),
        method: form.method,
        ...(form.subscriptionId ? { subscriptionId: Number(form.subscriptionId) } : {}),
        ...(form.transactionRef ? { transactionRef: form.transactionRef } : {}),
        ...(form.notes ? { notes: form.notes } : {}),
      };
      await api.post('/payments', payload);
      setNotice('Payment recorded successfully.');
      setShowForm(false);
      setForm({ memberId: '', amount: '', method: 'CASH', subscriptionId: '', transactionRef: '', notes: '' });
      load(1);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function doRefund() {
    if (!refundTarget) return;
    setBusyId(refundTarget.id);
    try {
      await api.post(`/payments/${refundTarget.id}/refund`);
      setNotice(`Payment ${formatINR(refundTarget.amount)} refunded.`);
      setRefundTarget(null);
      load(page);
    } catch (e) {
      setError(errMsg(e));
      setRefundTarget(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Payments</h1>
        <Button onClick={openForm}>+ Record Payment</Button>
      </div>
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <span className="text-sm text-gray-400">{total} payment{total === 1 ? '' : 's'}</span>
        {loading ? <Spinner label="Loading payments…" /> : items.length === 0 ? (
          <Empty message="No payments recorded yet." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Subscription</th>
                  <th className="py-2 pr-3">Reference</th>
                  <th className="py-2 pr-3">Invoice</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((p) => (
                  <tr key={p.id} className="border-b border-gray-800/60 last:border-0">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{p.member?.user?.fullName || `Member #${p.memberId}`}</div>
                      <div className="text-xs text-gray-400">{p.member?.membershipId || ''}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{formatINR(p.amount)}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{p.method}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{p.subscription?.plan?.name || (p.subscriptionId ? `#${p.subscriptionId}` : '—')}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{p.transactionRef || '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{p.invoice?.invoiceNo || '—'}</td>
                    <td className="py-2.5 pr-3"><Badge tone={statusTone[p.status] || 'gray'}>{p.status}</Badge></td>
                    <td className="py-2.5 pr-3 text-gray-300">{formatDate(p.createdAt)}</td>
                    <td className="py-2.5 text-right">
                      {p.status === 'COMPLETED' && (
                        <Button variant="secondary" disabled={busyId === p.id} onClick={() => setRefundTarget(p)}>Refund</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1)}>Next →</Button>
        </div>
      </Card>

      {showForm && (
        <Modal title="Record Payment" onClose={() => setShowForm(false)}>
          <form onSubmit={submit} className="space-y-3">
            <Field label="Member *">
              <select className={inputCls} value={form.memberId} onChange={(e) => onMemberChange(e.target.value)} required>
                <option value="">Select a member…</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.user?.fullName} ({m.membershipId})</option>)}
              </select>
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Amount (₹) *"><input type="number" min="0" step="0.01" className={inputCls} value={form.amount} onChange={(e) => set('amount', e.target.value)} required /></Field>
              <Field label="Method *">
                <select className={inputCls} value={form.method} onChange={(e) => set('method', e.target.value)}>
                  {METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Subscription (optional)">
              <select className={inputCls} value={form.subscriptionId} onChange={(e) => set('subscriptionId', e.target.value)} disabled={!form.memberId}>
                <option value="">No subscription / walk-in payment</option>
                {subs.map((s) => (
                  <option key={s.id} value={s.id}>{s.plan?.name} — {formatDate(s.startDate)} → {formatDate(s.endDate)} ({s.status})</option>
                ))}
              </select>
            </Field>
            <Field label="Transaction reference"><input className={inputCls} value={form.transactionRef} onChange={(e) => set('transactionRef', e.target.value)} placeholder="UPI txn id / receipt no." /></Field>
            <Field label="Notes"><input className={inputCls} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Recording…' : 'Record Payment'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {refundTarget && (
        <Modal title="Refund payment?" onClose={() => setRefundTarget(null)}>
          <p className="text-sm text-gray-300">
            Refund <b>{formatINR(refundTarget.amount)}</b> paid by {refundTarget.member?.user?.fullName || `member #${refundTarget.memberId}`} via {refundTarget.method}? The payment status will change to REFUNDED.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button variant="danger" disabled={busyId === refundTarget.id} onClick={doRefund}>{busyId === refundTarget.id ? 'Refunding…' : 'Refund Payment'}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
