// Admin Subscriptions — table with renew/cancel, create-subscription form.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const statusTone = { ACTIVE: 'green', EXPIRED: 'red', CANCELLED: 'red', PENDING: 'amber' };
const STATUS_OPTIONS = ['', 'ACTIVE', 'EXPIRED', 'CANCELLED', 'PENDING'];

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

export default function Subscriptions() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [memberId, setMemberId] = useState('');
  const [planId, setPlanId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [confirming, setConfirming] = useState(null); // {sub, action: 'renew'|'cancel'}

  async function load(p = 1, st = status) {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/subscriptions', {
        params: { page: p, limit: 10, ...(st ? { status: st } : {}) },
      });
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

  useEffect(() => { load(1, status); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openCreate() {
    setShowCreate(true);
    setMemberId('');
    setPlanId('');
    setStartDate('');
    try {
      const [mRes, pRes] = await Promise.all([
        api.get('/members', { params: { limit: 100 } }),
        api.get('/plans', { params: { limit: 100 } }),
      ]);
      setMembers(mRes.data.items || []);
      setPlans((pRes.data.items || []).filter((p) => p.isActive !== false));
    } catch (e) {
      setError(errMsg(e));
    }
  }

  async function submitCreate(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.post('/subscriptions', {
        memberId: Number(memberId),
        planId: Number(planId),
        ...(startDate ? { startDate } : {}),
      });
      setNotice('Subscription created successfully.');
      setShowCreate(false);
      load(1, status);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function doAction() {
    if (!confirming) return;
    const { sub, action } = confirming;
    setBusyId(sub.id);
    setError('');
    try {
      if (action === 'renew') {
        await api.post(`/subscriptions/${sub.id}/renew`);
        setNotice('Subscription renewed — a new subscription was created and the old one marked expired.');
      } else {
        await api.post(`/subscriptions/${sub.id}/cancel`);
        setNotice('Subscription cancelled.');
      }
      setConfirming(null);
      load(page, status);
    } catch (err) {
      setError(errMsg(err));
      setConfirming(null);
    } finally {
      setBusyId(null);
    }
  }

  const daysLeft = (s) => Math.ceil((new Date(s.endDate) - new Date()) / (1000 * 60 * 60 * 24));

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Subscriptions</h1>
        <Button onClick={openCreate}>+ New Subscription</Button>
      </div>
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <div className="flex flex-wrap gap-3">
          <select className={`${inputCls} w-48`} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.filter(Boolean).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span className="ml-auto self-center text-sm text-gray-400">{total} subscription{total === 1 ? '' : 's'}</span>
        </div>

        {loading ? <Spinner label="Loading subscriptions…" /> : items.length === 0 ? (
          <Empty message="No subscriptions found for this filter." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Start</th>
                  <th className="py-2 pr-3">End</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((s) => {
                  const left = daysLeft(s);
                  return (
                    <tr key={s.id} className="border-b border-gray-800/60 last:border-0">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{s.member?.user?.fullName || `Member #${s.memberId}`}</div>
                        <div className="text-xs text-gray-400">{s.member?.membershipId || ''}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-gray-300">{s.plan?.name || `Plan #${s.planId}`}</td>
                      <td className="py-2.5 pr-3 text-gray-300">{formatDate(s.startDate)}</td>
                      <td className="py-2.5 pr-3 text-gray-300">
                        {formatDate(s.endDate)}
                        {s.status === 'ACTIVE' && left <= 7 && (
                          <span className="ml-2 text-xs text-amber-400">({left <= 0 ? 'ends today' : `${left}d left`})</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-gray-300">{formatINR(s.pricePaid)}</td>
                      <td className="py-2.5 pr-3"><Badge tone={statusTone[s.status] || 'gray'}>{s.status}</Badge></td>
                      <td className="py-2.5 text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" disabled={busyId === s.id || s.status === 'CANCELLED'} onClick={() => setConfirming({ sub: s, action: 'renew' })}>Renew</Button>
                          <Button variant="danger" disabled={busyId === s.id || s.status === 'CANCELLED'} onClick={() => setConfirming({ sub: s, action: 'cancel' })}>Cancel</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1, status)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1, status)}>Next →</Button>
        </div>
      </Card>

      {showCreate && (
        <Modal title="New Subscription" onClose={() => setShowCreate(false)}>
          <form onSubmit={submitCreate} className="space-y-3">
            <Field label="Member *">
              <select className={inputCls} value={memberId} onChange={(e) => setMemberId(e.target.value)} required>
                <option value="">Select a member…</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.user?.fullName} ({m.membershipId})</option>)}
              </select>
            </Field>
            <Field label="Plan *">
              <select className={inputCls} value={planId} onChange={(e) => setPlanId(e.target.value)} required>
                <option value="">Select a plan…</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} — {formatINR(p.price)} ({p.durationDays} days)</option>
                ))}
              </select>
            </Field>
            <Field label="Start date (optional — defaults to today)" hint="End date is calculated from the plan duration.">
              <input type="date" className={inputCls} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create Subscription'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {confirming && (
        <Modal
          title={confirming.action === 'renew' ? 'Renew subscription?' : 'Cancel subscription?'}
          onClose={() => setConfirming(null)}
        >
          <p className="text-sm text-gray-300">
            {confirming.action === 'renew'
              ? `Renew ${confirming.sub.member?.user?.fullName || 'this member'}'s ${confirming.sub.plan?.name || ''} subscription? A new subscription is created on the same plan and the current one is marked expired.`
              : `Cancel ${confirming.sub.member?.user?.fullName || 'this member'}'s ${confirming.sub.plan?.name || ''} subscription? A cancelled subscription cannot be renewed.`}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(null)}>Keep as is</Button>
            <Button variant={confirming.action === 'renew' ? 'primary' : 'danger'} disabled={busyId === confirming.sub.id} onClick={doAction}>
              {busyId === confirming.sub.id ? 'Working…' : confirming.action === 'renew' ? 'Renew' : 'Cancel Subscription'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
