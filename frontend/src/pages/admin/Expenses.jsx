// Admin Expenses — table + add/edit/delete, monthly finance summary cards.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, StatCard, formatDate, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const CATEGORIES = ['RENT', 'SALARY', 'EQUIPMENT', 'UTILITIES', 'OTHER'];
const categoryTone = { RENT: 'blue', SALARY: 'orange', EQUIPMENT: 'amber', UTILITIES: 'green', OTHER: 'gray' };

function monthKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const emptyForm = { category: 'OTHER', description: '', amount: '', spentOn: '' };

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

export default function Expenses() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState(monthKey(new Date()));
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  async function load(p = 1, cat = category) {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/expenses', {
        params: { page: p, limit: 10, ...(cat ? { category: cat } : {}) },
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

  async function loadSummary(m = month) {
    try {
      const { data } = await api.get('/expenses/summary', { params: { month: m } });
      setSummary(data);
    } catch (e) {
      setError(errMsg(e));
    }
  }

  useEffect(() => { load(1, category); }, [category]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadSummary(month); }, [month]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function openAdd() {
    setForm({ ...emptyForm, spentOn: new Date().toISOString().slice(0, 10) });
    setShowAdd(true);
  }
  function openEdit(x) {
    setForm({
      category: x.category || 'OTHER',
      description: x.description || '',
      amount: x.amount ?? '',
      spentOn: x.spentOn ? String(x.spentOn).slice(0, 10) : '',
    });
    setEditing(x);
  }

  function toPayload(f) {
    return {
      category: f.category,
      description: f.description || undefined,
      amount: Number(f.amount),
      ...(f.spentOn ? { spentOn: f.spentOn } : {}),
    };
  }

  async function submitAdd(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.post('/expenses', toPayload(form));
      setNotice('Expense added successfully.');
      setShowAdd(false);
      load(1, category);
      loadSummary(month);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function submitEdit(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.put(`/expenses/${editing.id}`, toPayload(form));
      setNotice('Expense updated successfully.');
      setEditing(null);
      load(page, category);
      loadSummary(month);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function confirmDelete() {
    setSaving(true);
    try {
      await api.delete(`/expenses/${deleting.id}`);
      setNotice('Expense deleted.');
      setDeleting(null);
      load(page, category);
      loadSummary(month);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  const formFields = () => (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Category *">
          <select className={inputCls} value={form.category} onChange={(e) => set('category', e.target.value)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Amount (₹) *"><input type="number" min="0" step="0.01" className={inputCls} value={form.amount} onChange={(e) => set('amount', e.target.value)} required /></Field>
        <Field label="Date">
          <input type="date" className={inputCls} value={form.spentOn} onChange={(e) => set('spentOn', e.target.value)} />
        </Field>
      </div>
      <Field label="Description"><input className={inputCls} value={form.description} onChange={(e) => set('description', e.target.value)} placeholder="e.g. Monthly rent for gym hall" /></Field>
    </>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Expenses</h1>
        <Button onClick={openAdd}>+ Add Expense</Button>
      </div>
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="mt-5 flex flex-wrap items-end gap-3">
        <Field label="Summary month">
          <input type="month" className={inputCls} value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Revenue" value={formatINR(summary?.totalRevenue)} sub={`${summary?.paymentCount || 0} completed payments`} accent="text-emerald-400" />
        <StatCard label="Expenses" value={formatINR(summary?.totalExpenses)} sub={`${summary?.expenseCount || 0} expense entries`} accent="text-red-400" />
        <StatCard
          label="Profit"
          value={formatINR((Number(summary?.totalRevenue || 0) - Number(summary?.totalExpenses || 0)))}
          accent={(Number(summary?.totalRevenue || 0) - Number(summary?.totalExpenses || 0)) >= 0 ? 'text-emerald-400' : 'text-red-400'}
        />
        <StatCard label="Month" value={summary?.month || month} sub="YYYY-MM" accent="text-blue-400" />
      </div>

      <Card className="mt-5">
        <div className="flex flex-wrap gap-3">
          <select className={`${inputCls} w-48`} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <span className="ml-auto self-center text-sm text-gray-400">{total} expense{total === 1 ? '' : 's'}</span>
        </div>

        {loading ? <Spinner label="Loading expenses…" /> : items.length === 0 ? (
          <Empty message="No expenses found for this filter." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Description</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((x) => (
                  <tr key={x.id} className="border-b border-gray-800/60 last:border-0">
                    <td className="py-2.5 pr-3"><Badge tone={categoryTone[x.category] || 'gray'}>{x.category}</Badge></td>
                    <td className="py-2.5 pr-3 text-gray-300">{x.description || '—'}</td>
                    <td className="py-2.5 pr-3 font-medium">{formatINR(x.amount)}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{formatDate(x.spentOn)}</td>
                    <td className="py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => openEdit(x)}>Edit</Button>
                        <Button variant="danger" onClick={() => setDeleting(x)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1, category)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1, category)}>Next →</Button>
        </div>
      </Card>

      {showAdd && (
        <Modal title="Add Expense" onClose={() => setShowAdd(false)}>
          <form onSubmit={submitAdd} className="space-y-3">
            {formFields()}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add Expense'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title="Edit Expense" onClose={() => setEditing(null)}>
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
        <Modal title="Delete expense?" onClose={() => setDeleting(null)}>
          <p className="text-sm text-gray-300">Delete this {deleting.category} expense of <b>{formatINR(deleting.amount)}</b>{deleting.description ? ` (${deleting.description})` : ''}?</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" disabled={saving} onClick={confirmDelete}>{saving ? 'Deleting…' : 'Delete'}</Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
