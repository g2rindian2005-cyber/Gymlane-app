// Admin Plans — membership plan cards with add/edit/delete.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, PageHeader, Spinner, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const PLAN_TYPES = ['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'PERSONAL_TRAINING'];

const emptyForm = { name: '', type: 'MONTHLY', durationDays: 30, price: '', discountPct: 0, features: '', isActive: true };

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#121212] shadow-[0_0_40px_rgba(0,0,0,0.6)] p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-gray-400 hover:bg-gray-800 hover:text-white">✕</button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function effectivePrice(p) {
  return Number(p.price || 0) * (1 - Number(p.discountPct || 0) / 100);
}

export default function Plans() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/plans', { params: { limit: 100 } });
      setItems(data.items || []);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function openAdd() { setForm(emptyForm); setShowAdd(true); }
  function openEdit(p) {
    setForm({
      name: p.name || '', type: p.type || 'MONTHLY', durationDays: p.durationDays ?? 30,
      price: p.price ?? '', discountPct: p.discountPct ?? 0,
      features: Array.isArray(p.features) ? p.features.join(', ') : (p.features || ''),
      isActive: p.isActive !== false,
    });
    setEditing(p);
  }

  function toPayload(f) {
    return {
      name: f.name,
      type: f.type,
      durationDays: Number(f.durationDays),
      price: Number(f.price),
      discountPct: Number(f.discountPct || 0),
      features: f.features || undefined,
      isActive: f.isActive,
    };
  }

  async function submitAdd(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.post('/plans', toPayload(form));
      setNotice('Plan created successfully.');
      setShowAdd(false);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function submitEdit(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.put(`/plans/${editing.id}`, toPayload(form));
      setNotice('Plan updated successfully.');
      setEditing(null);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function confirmDelete() {
    setSaving(true);
    try {
      await api.delete(`/plans/${deleting.id}`);
      setNotice(`Plan "${deleting.name}" deleted.`);
      setDeleting(null);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  const formFields = () => (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Plan name *"><input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} required placeholder="e.g. Monthly" /></Field>
        <Field label="Type *">
          <select className={inputCls} value={form.type} onChange={(e) => set('type', e.target.value)}>
            {PLAN_TYPES.map((t) => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}
          </select>
        </Field>
        <Field label="Duration (days) *"><input type="number" min="1" className={inputCls} value={form.durationDays} onChange={(e) => set('durationDays', e.target.value)} required /></Field>
        <Field label="Price (₹) *"><input type="number" min="0" step="0.01" className={inputCls} value={form.price} onChange={(e) => set('price', e.target.value)} required /></Field>
        <Field label="Discount (%)"><input type="number" min="0" max="100" step="0.01" className={inputCls} value={form.discountPct} onChange={(e) => set('discountPct', e.target.value)} /></Field>
        <Field label="Features (comma separated)"><input className={inputCls} value={form.features} onChange={(e) => set('features', e.target.value)} placeholder="Locker, Diet plan, …" /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-300">
        <input type="checkbox" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} className="h-4 w-4 accent-neon" />
        Active (available for new subscriptions)
      </label>
    </>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Membership Plans"
        subtitle="Pricing plans members can subscribe to — duration, price and included features."
        actions={[<Button key="add" onClick={openAdd}>+ Add Plan</Button>]}
      />
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      {loading ? <Spinner label="Loading plans…" /> : items.length === 0 ? (
        <Card className="mt-5"><Empty message="No plans yet. Create the first membership plan." /></Card>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {items.map((p) => (
            <Card key={p.id} className="glass-hover flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{p.name}</h2>
                  <p className="text-xs text-gray-400">{p.type?.replaceAll('_', ' ')} · {p.durationDays} days</p>
                </div>
                <Badge tone={p.isActive ? 'green' : 'gray'}>{p.isActive ? 'Active' : 'Inactive'}</Badge>
              </div>
              <div className="mt-3">
                {Number(p.discountPct || 0) > 0 ? (
                  <div>
                    <span className="text-2xl font-bold text-neon-soft">{formatINR(effectivePrice(p))}</span>
                    <span className="ml-2 text-sm text-gray-500 line-through">{formatINR(p.price)}</span>
                    <span className="ml-2 text-xs font-medium text-emerald-400">{Number(p.discountPct)}% off</span>
                  </div>
                ) : (
                  <span className="text-2xl font-bold text-neon-soft">{formatINR(p.price)}</span>
                )}
              </div>
              {p.features && (
                <ul className="mt-3 space-y-1 text-sm text-gray-300">
                  {(Array.isArray(p.features) ? p.features : String(p.features).split(',')).map((f, i) => (
                    <li key={i} className="flex gap-2"><span className="text-emerald-400">✓</span>{String(f).trim()}</li>
                  ))}
                </ul>
              )}
              <div className="mt-auto flex gap-2 pt-4">
                <Button variant="secondary" onClick={() => openEdit(p)}>Edit</Button>
                <Button variant="danger" onClick={() => setDeleting(p)}>Delete</Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {showAdd && (
        <Modal title="Add Plan" onClose={() => setShowAdd(false)}>
          <form onSubmit={submitAdd} className="space-y-3">
            {formFields()}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Create Plan'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={`Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={submitEdit} className="space-y-3">
            {formFields()}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal title="Delete plan?" onClose={() => setDeleting(null)}>
          <p className="text-sm text-gray-300">Delete plan <b>{deleting.name}</b>? Existing subscriptions on this plan are not affected, but no new subscription can use it.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" disabled={saving} onClick={confirmDelete}>{saving ? 'Deleting…' : 'Delete'}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
