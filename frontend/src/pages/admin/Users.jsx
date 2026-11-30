// Admin Users — staff user table (role filter + search), create staff user,
// deactivate / reactivate.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const ROLES = ['ADMIN', 'TRAINER', 'RECEPTIONIST'];
const roleTone = { ADMIN: 'orange', TRAINER: 'blue', RECEPTIONIST: 'amber', MEMBER: 'gray' };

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

export default function Users() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', fullName: '', phone: '', role: 'RECEPTIONIST' });
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [confirming, setConfirming] = useState(null); // user to deactivate

  async function load(p = 1, r = role, s = search) {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/users', {
        params: { page: p, limit: 10, ...(r ? { role: r } : {}), ...(s ? { search: s } : {}) },
      });
      // NOTE: GET /users returns { users, total, page, pages } (not { items }).
      setItems(data.users || data.items || []);
      setTotal(data.total || 0);
      setPage(data.page || p);
      setPages(data.pages || 1);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(1, role, search); }, [role, search]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => {
      if (searchInput !== search) { setSearch(searchInput); setPage(1); }
    }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function submitCreate(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.post('/users', form);
      setNotice(`Staff user ${form.fullName} (${form.role}) created.`);
      setShowCreate(false);
      setForm({ email: '', password: '', fullName: '', phone: '', role: 'RECEPTIONIST' });
      load(1, role, search);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function setActive(u, isActive) {
    setBusyId(u.id);
    try {
      await api.put(`/users/${u.id}`, { isActive });
      setNotice(`${u.fullName} ${isActive ? 'reactivated' : 'deactivated'}.`);
      setConfirming(null);
      load(page, role, search);
    } catch (e) {
      setError(errMsg(e));
      setConfirming(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Users</h1>
        <Button onClick={() => setShowCreate(true)}>+ Create Staff User</Button>
      </div>
      <p className="mt-1 text-sm text-gray-400">Staff accounts only (Admin / Trainer / Receptionist). Members register via the sign-up page.</p>
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <div className="flex flex-wrap gap-3">
          <input className={`${inputCls} max-w-xs`} placeholder="Search by name or email…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          <select className={`${inputCls} w-48`} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">All roles</option>
            {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            <option value="MEMBER">MEMBER</option>
          </select>
          <span className="ml-auto self-center text-sm text-gray-400">{total} user{total === 1 ? '' : 's'}</span>
        </div>

        {loading ? <Spinner label="Loading users…" /> : items.length === 0 ? (
          <Empty message="No users found for this filter." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Role</th>
                  <th className="py-2 pr-3">Phone</th>
                  <th className="py-2 pr-3">Last login</th>
                  <th className="py-2 pr-3">Created</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((u) => {
                  const roleName = typeof u.role === 'string' ? u.role : u.role?.name;
                  return (
                    <tr key={u.id} className="border-b border-gray-800/60 last:border-0">
                      <td className="py-2.5 pr-3">
                        <div className="font-medium">{u.fullName}</div>
                        <div className="text-xs text-gray-400">{u.email}</div>
                      </td>
                      <td className="py-2.5 pr-3"><Badge tone={roleTone[roleName] || 'gray'}>{roleName || '—'}</Badge></td>
                      <td className="py-2.5 pr-3 text-gray-300">{u.phone || '—'}</td>
                      <td className="py-2.5 pr-3 text-gray-300">{u.lastLoginAt ? formatDate(u.lastLoginAt) : 'Never'}</td>
                      <td className="py-2.5 pr-3 text-gray-300">{formatDate(u.createdAt)}</td>
                      <td className="py-2.5 pr-3"><Badge tone={u.isActive ? 'green' : 'red'}>{u.isActive ? 'Active' : 'Inactive'}</Badge></td>
                      <td className="py-2.5 text-right">
                        {u.isActive ? (
                          <Button variant="danger" disabled={busyId === u.id} onClick={() => setConfirming(u)}>Deactivate</Button>
                        ) : (
                          <Button variant="secondary" disabled={busyId === u.id} onClick={() => setActive(u, true)}>Reactivate</Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between text-sm">
          <Button variant="secondary" disabled={page <= 1 || loading} onClick={() => load(page - 1, role, search)}>← Previous</Button>
          <span className="text-gray-400">Page {page} of {pages}</span>
          <Button variant="secondary" disabled={page >= pages || loading} onClick={() => load(page + 1, role, search)}>Next →</Button>
        </div>
      </Card>

      {showCreate && (
        <Modal title="Create Staff User" onClose={() => setShowCreate(false)}>
          <form onSubmit={submitCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full name *"><input className={inputCls} value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required /></Field>
              <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
              <Field label="Email *"><input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} required /></Field>
              <Field label="Password *"><input type="password" className={inputCls} value={form.password} onChange={(e) => set('password', e.target.value)} required minLength={6} /></Field>
            </div>
            <Field label="Role *">
              <select className={inputCls} value={form.role} onChange={(e) => set('role', e.target.value)}>
                {ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <p className="text-xs text-gray-500">Trainers created here get a login account; use the Trainers page to add their trainer profile (specialization, rate). Members cannot be created here — they register via sign-up.</p>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowCreate(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create User'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {confirming && (
        <Modal title="Deactivate user?" onClose={() => setConfirming(null)}>
          <p className="text-sm text-gray-300">
            Deactivate <b>{confirming.fullName}</b> ({confirming.email})? They will no longer be able to sign in. You can reactivate them later. (You cannot deactivate your own account — the API rejects it.)
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="danger" disabled={busyId === confirming.id} onClick={() => setActive(confirming, false)}>
              {busyId === confirming.id ? 'Deactivating…' : 'Deactivate'}
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
