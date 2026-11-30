// Admin Members — searchable/filterable table, add/edit/delete, detail drawer
// with the member's subscriptions and payments.
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/client';
import { Avatar, Badge, Button, Card, Empty, Field, PageHeader, Spinner, Table, formatDate, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const statusTone = { ACTIVE: 'green', EXPIRED: 'red', INACTIVE: 'gray', SUSPENDED: 'amber' };
const STATUS_OPTIONS = ['', 'ACTIVE', 'INACTIVE', 'EXPIRED', 'SUSPENDED'];

const emptyForm = {
  email: '', password: '', fullName: '', phone: '',
  dateOfBirth: '', gender: '', address: '', fitnessGoal: '', status: 'ACTIVE',
};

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

export default function Members() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchParams, setSearchParams] = useSearchParams();
  const qParam = searchParams.get('q') || '';
  // Layout search pill navigates here with ?q= — honour it (server search + client-side filter below).
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async (p = page, s = search, st = status) => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/members', {
        params: { page: p, limit: 10, ...(s ? { search: s } : {}), ...(st ? { status: st } : {}) },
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
  }, [page, search, status]);

  useEffect(() => { if (qParam) { setSearchInput(qParam); setSearch(qParam); setPage(1); } }, [qParam]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  // Debounce the search box.
  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== search) {
        setSearch(searchInput);
        setPage(1);
      }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  useEffect(() => { load(1, search, status); }, [search, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function openAdd() {
    setForm(emptyForm);
    setShowAdd(true);
  }
  function openEdit(m) {
    setForm({
      email: m.user?.email || '', password: '', fullName: m.user?.fullName || '',
      phone: m.user?.phone || '', dateOfBirth: m.dateOfBirth ? String(m.dateOfBirth).slice(0, 10) : '',
      gender: m.gender || '', address: m.address || '', fitnessGoal: m.fitnessGoal || '', status: m.status || 'ACTIVE',
    });
    setEditing(m);
  }

  async function submitAdd(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = { ...form };
      if (!payload.dateOfBirth) delete payload.dateOfBirth;
      await api.post('/members', payload);
      setNotice('Member added successfully.');
      setShowAdd(false);
      load(1, search, status);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  async function submitEdit(e) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { email: _email, password: _password, ...rest } = form; // email/password are not editable via PUT
      const payload = { ...rest };
      if (!payload.dateOfBirth) delete payload.dateOfBirth;
      await api.put(`/members/${editing.id}`, payload);
      setNotice('Member updated successfully.');
      setEditing(null);
      load(page, search, status);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setSaving(true);
    try {
      await api.delete(`/members/${deleting.id}`);
      setNotice(`Member ${deleting.user?.fullName || deleting.membershipId} deleted.`);
      setDeleting(null);
      load(page, search, status);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(m) {
    setDetail(m);
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/members/${m.id}`);
      setDetail(data);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setDetailLoading(false);
    }
  }

  // Client-side filter (name / phone / membershipId) on the fetched list,
  // driven by the live search state (seeded from ?q= when the Layout search pill lands here).
  const visibleItems = search
    ? items.filter((m) => {
        const q = search.trim().toLowerCase();
        return (m.user?.fullName || '').toLowerCase().includes(q) || (m.user?.phone || '').toLowerCase().includes(q) || (m.membershipId || '').toLowerCase().includes(q);
      })
    : items;

  const formFields = (isAdd) => (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name *"><input className={inputCls} value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required /></Field>
        <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        {isAdd && (
          <>
            <Field label="Email *"><input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} required /></Field>
            <Field label="Password *"><input type="password" className={inputCls} value={form.password} onChange={(e) => set('password', e.target.value)} required minLength={6} /></Field>
          </>
        )}
        <Field label="Date of birth"><input type="date" className={inputCls} value={form.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} /></Field>
        <Field label="Gender">
          <select className={inputCls} value={form.gender} onChange={(e) => set('gender', e.target.value)}>
            <option value="">—</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
          </select>
        </Field>
        <Field label="Fitness goal"><input className={inputCls} value={form.fitnessGoal} onChange={(e) => set('fitnessGoal', e.target.value)} placeholder="e.g. Weight loss" /></Field>
        <Field label="Status">
          <select className={inputCls} value={form.status} onChange={(e) => set('status', e.target.value)}>
            {STATUS_OPTIONS.filter(Boolean).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Address"><textarea className={inputCls} rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
    </>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Members"
        subtitle="Every member, their status and membership — search, add, edit or view full history."
        actions={[<Button key="add" onClick={openAdd}>+ Add Member</Button>]}
      />
      {qParam && (
        <div className="flex items-center gap-2 text-sm text-gray-300">
          <span>Search results for <b className="text-neon-soft">“{qParam}”</b> — {visibleItems.length} of {total} shown.</span>
          <button className="font-medium text-neon-soft hover:underline" onClick={() => { setSearchParams({}); setSearchInput(''); setSearch(''); }}>Clear search</button>
        </div>
      )}
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <div className="flex flex-wrap gap-3">
          <input className={`${inputCls} max-w-xs`} placeholder="Search by name or membership ID…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          <select className={`${inputCls} w-44`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            {STATUS_OPTIONS.filter(Boolean).map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <span className="ml-auto self-center text-sm text-gray-400">{total} member{total === 1 ? '' : 's'}</span>
        </div>

        {loading ? <Spinner label="Loading members…" /> : visibleItems.length === 0 ? (
          <Empty message="No members found. Try a different search or add a member." />
        ) : (
          <Table headers={['Member', 'Membership ID', 'Phone', 'Status', 'Joined', 'Actions']}>
                {visibleItems.map((m) => (
                  <tr key={m.id} className="cursor-pointer border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]" onClick={() => openDetail(m)}>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.user?.fullName || '?'} />
                        <div>
                          <div className="font-medium">{m.user?.fullName || '—'}</div>
                          <div className="text-xs text-gray-400">{m.user?.email || ''}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-300">{m.membershipId}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{m.user?.phone || '—'}</td>
                    <td className="py-2.5 pr-3"><Badge tone={statusTone[m.status] || 'gray'}>{m.status}</Badge></td>
                    <td className="py-2.5 pr-3 text-gray-300">{formatDate(m.joinedAt)}</td>
                    <td className="py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => openEdit(m)}>Edit</Button>
                        <Button variant="danger" onClick={() => setDeleting(m)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </Table>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1, search, status)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1, search, status)}>Next →</Button>
        </div>
      </Card>

      {showAdd && (
        <Modal title="Add Member" onClose={() => setShowAdd(false)}>
          <form onSubmit={submitAdd} className="space-y-3">
            {formFields(true)}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add Member'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={`Edit ${editing.user?.fullName || editing.membershipId}`} onClose={() => setEditing(null)}>
          <form onSubmit={submitEdit} className="space-y-3">
            {formFields(false)}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {deleting && (
        <Modal title="Delete member?" onClose={() => setDeleting(null)}>
          <p className="text-sm text-gray-300">
            This will soft-delete <b>{deleting.user?.fullName || deleting.membershipId}</b> ({deleting.membershipId}) and deactivate their login. This cannot be undone from here.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" disabled={saving} onClick={confirmDelete}>{saving ? 'Deleting…' : 'Delete'}</Button>
          </div>
        </Modal>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 bg-black/70" onClick={() => setDetail(null)}>
          <div className="absolute right-0 top-0 h-full w-full max-w-md overflow-y-auto border-l border-gray-800 bg-gray-900 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Avatar name={detail.user?.fullName || '?'} />
                <h2 className="text-lg font-semibold">{detail.user?.fullName || 'Member'}</h2>
              </div>
              <button onClick={() => setDetail(null)} className="rounded-lg px-2 py-1 text-gray-400 hover:bg-gray-800 hover:text-white">✕</button>
            </div>
            {detailLoading ? <Spinner label="Loading details…" /> : (
              <>
                <dl className="mt-4 space-y-2 text-sm">
                  <div className="flex justify-between"><dt className="text-gray-400">Membership ID</dt><dd>{detail.membershipId}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Email</dt><dd>{detail.user?.email || '—'}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Phone</dt><dd>{detail.user?.phone || '—'}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Status</dt><dd><Badge tone={statusTone[detail.status] || 'gray'}>{detail.status}</Badge></dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Joined</dt><dd>{formatDate(detail.joinedAt)}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Fitness goal</dt><dd>{detail.fitnessGoal || '—'}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Gender</dt><dd>{detail.gender || '—'}</dd></div>
                  <div className="flex justify-between"><dt className="text-gray-400">Address</dt><dd className="text-right">{detail.address || '—'}</dd></div>
                </dl>

                <h3 className="mt-6 text-sm font-semibold">Subscriptions</h3>
                {(detail.subscriptions || []).length === 0 ? (
                  <p className="mt-2 text-sm text-gray-400">No subscriptions yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {detail.subscriptions.map((s) => (
                      <li key={s.id} className="rounded-lg border border-gray-800 bg-gray-950 p-3 text-sm">
                        <div className="flex justify-between"><span className="font-medium">{s.plan?.name || `Plan #${s.planId}`}</span><Badge tone={statusTone[s.status] || 'gray'}>{s.status}</Badge></div>
                        <div className="mt-1 text-xs text-gray-400">{formatDate(s.startDate)} → {formatDate(s.endDate)} · {formatINR(s.pricePaid)}</div>
                      </li>
                    ))}
                  </ul>
                )}

                <h3 className="mt-6 text-sm font-semibold">Payments</h3>
                {(detail.payments || []).length === 0 ? (
                  <p className="mt-2 text-sm text-gray-400">No payments yet.</p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {detail.payments.map((p) => (
                      <li key={p.id} className="flex justify-between rounded-lg border border-gray-800 bg-gray-950 p-3 text-sm">
                        <span>{formatDate(p.createdAt)} · {p.method}</span>
                        <span className="font-medium">{formatINR(p.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
