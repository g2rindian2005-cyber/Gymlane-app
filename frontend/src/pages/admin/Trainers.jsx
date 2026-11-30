// Admin Trainers — table, add/edit/delete, assign members, view assigned members.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatINR, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

const emptyForm = {
  email: '', password: '', fullName: '', phone: '',
  specialization: '', experienceYears: '', certifications: '', bio: '', hourlyRate: '', isAvailable: true,
};

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onClose}>
      <div className={`max-h-[90vh] w-full ${wide ? 'max-w-2xl' : 'max-w-lg'} overflow-y-auto rounded-2xl border border-gray-800 bg-gray-900 p-6`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-lg px-2 py-1 text-gray-400 hover:bg-gray-800 hover:text-white">✕</button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export default function Trainers() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [assigning, setAssigning] = useState(null);
  const [memberOptions, setMemberOptions] = useState([]);
  const [selectedMember, setSelectedMember] = useState('');
  const [viewing, setViewing] = useState(null);
  const [assigned, setAssigned] = useState([]);
  const [assignedLoading, setAssignedLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/trainers', { params: { limit: 100, ...(search ? { search } : {}) } });
      setItems(data.items || []);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  function openAdd() { setForm(emptyForm); setShowAdd(true); }
  function openEdit(t) {
    setForm({
      email: t.user?.email || '', password: '', fullName: t.user?.fullName || '',
      phone: t.user?.phone || '', specialization: t.specialization || '',
      experienceYears: t.experienceYears ?? '', certifications: t.certifications || '',
      bio: t.bio || '', hourlyRate: t.hourlyRate ?? '', isAvailable: t.isAvailable !== false,
    });
    setEditing(t);
  }

  function toPayload(f, isAdd) {
    const p = {
      specialization: f.specialization || undefined,
      experienceYears: f.experienceYears === '' ? undefined : Number(f.experienceYears),
      certifications: f.certifications || undefined,
      bio: f.bio || undefined,
      hourlyRate: f.hourlyRate === '' ? undefined : Number(f.hourlyRate),
      isAvailable: f.isAvailable,
      fullName: f.fullName,
      phone: f.phone || undefined,
    };
    if (isAdd) { p.email = f.email; p.password = f.password; }
    return p;
  }

  async function submitAdd(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.post('/trainers', toPayload(form, true));
      setNotice('Trainer added successfully.');
      setShowAdd(false);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function submitEdit(e) {
    e.preventDefault();
    setSaving(true); setError('');
    try {
      await api.put(`/trainers/${editing.id}`, toPayload(form, false));
      setNotice('Trainer updated successfully.');
      setEditing(null);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function confirmDelete() {
    setSaving(true);
    try {
      await api.delete(`/trainers/${deleting.id}`);
      setNotice(`Trainer ${deleting.user?.fullName || ''} deleted.`);
      setDeleting(null);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function openAssign(t) {
    setAssigning(t);
    setSelectedMember('');
    try {
      const { data } = await api.get('/members', { params: { status: 'ACTIVE', limit: 100 } });
      setMemberOptions(data.items || []);
    } catch (e) { setError(errMsg(e)); }
  }

  async function submitAssign(e) {
    e.preventDefault();
    if (!selectedMember) return;
    setSaving(true); setError('');
    try {
      await api.post(`/trainers/${assigning.id}/assign`, { memberId: Number(selectedMember) });
      setNotice('Member assigned to trainer.');
      setAssigning(null);
      load();
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  }

  async function openAssigned(t) {
    setViewing(t);
    setAssignedLoading(true);
    try {
      const { data } = await api.get(`/trainers/${t.id}/members`);
      const rows = Array.isArray(data) ? data : (data.items || data.members || []);
      setAssigned(rows);
    } catch (e) {
      // Fall back to the assignments embedded in the list response.
      setAssigned((t.trainerAssignments || []).map((a) => a.member).filter(Boolean));
      setError(errMsg(e));
    } finally {
      setAssignedLoading(false);
    }
  }

  async function unassign(memberId) {
    if (!viewing) return;
    try {
      await api.delete(`/trainers/${viewing.id}/members/${memberId}`);
      setNotice('Member unassigned.');
      openAssigned(viewing);
      load();
    } catch (e) { setError(errMsg(e)); }
  }

  const assignedCount = (t) => (t.trainerAssignments || []).length;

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
        <Field label="Specialization"><input className={inputCls} value={form.specialization} onChange={(e) => set('specialization', e.target.value)} placeholder="e.g. Strength, Yoga" /></Field>
        <Field label="Experience (years)"><input type="number" min="0" className={inputCls} value={form.experienceYears} onChange={(e) => set('experienceYears', e.target.value)} /></Field>
        <Field label="Hourly rate (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.hourlyRate} onChange={(e) => set('hourlyRate', e.target.value)} /></Field>
        <Field label="Certifications"><input className={inputCls} value={form.certifications} onChange={(e) => set('certifications', e.target.value)} placeholder="Comma separated" /></Field>
      </div>
      <Field label="Bio"><textarea className={inputCls} rows={2} value={form.bio} onChange={(e) => set('bio', e.target.value)} /></Field>
      <label className="flex items-center gap-2 text-sm text-gray-300">
        <input type="checkbox" checked={form.isAvailable} onChange={(e) => set('isAvailable', e.target.checked)} className="h-4 w-4 accent-neon" />
        Available for new members
      </label>
    </>
  );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Trainers</h1>
        <Button onClick={openAdd}>+ Add Trainer</Button>
      </div>
      {notice && <div className="mt-4 rounded-lg border border-emerald-800 bg-emerald-950/60 px-4 py-3 text-sm text-emerald-300">{notice}</div>}
      {error && <div className="mt-4 rounded-lg border border-red-800 bg-red-950/60 px-4 py-3 text-sm text-red-300">{error}</div>}

      <Card className="mt-5">
        <input className={`${inputCls} max-w-xs`} placeholder="Search trainers by name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        {loading ? <Spinner label="Loading trainers…" /> : items.length === 0 ? (
          <Empty message="No trainers found. Add the first trainer." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase text-gray-400">
                  <th className="py-2 pr-3">Trainer</th>
                  <th className="py-2 pr-3">Specialization</th>
                  <th className="py-2 pr-3">Experience</th>
                  <th className="py-2 pr-3">Rate</th>
                  <th className="py-2 pr-3">Members</th>
                  <th className="py-2 pr-3">Available</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((t) => (
                  <tr key={t.id} className="border-b border-gray-800/60 last:border-0">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium">{t.user?.fullName || '—'}</div>
                      <div className="text-xs text-gray-400">{t.user?.email || ''}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-gray-300">{t.specialization || '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{t.experienceYears != null ? `${t.experienceYears} yrs` : '—'}</td>
                    <td className="py-2.5 pr-3 text-gray-300">{t.hourlyRate != null ? `${formatINR(t.hourlyRate)}/hr` : '—'}</td>
                    <td className="py-2.5 pr-3">
                      <button className="text-neon-soft hover:underline" onClick={() => openAssigned(t)}>
                        {assignedCount(t)} member{assignedCount(t) === 1 ? '' : 's'} →
                      </button>
                    </td>
                    <td className="py-2.5 pr-3"><Badge tone={t.isAvailable ? 'green' : 'gray'}>{t.isAvailable ? 'Yes' : 'No'}</Badge></td>
                    <td className="py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" onClick={() => openAssign(t)}>Assign</Button>
                        <Button variant="secondary" onClick={() => openEdit(t)}>Edit</Button>
                        <Button variant="danger" onClick={() => setDeleting(t)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {showAdd && (
        <Modal title="Add Trainer" onClose={() => setShowAdd(false)}>
          <form onSubmit={submitAdd} className="space-y-3">
            {formFields(true)}
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add Trainer'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title={`Edit ${editing.user?.fullName || ''}`} onClose={() => setEditing(null)}>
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
        <Modal title="Delete trainer?" onClose={() => setDeleting(null)}>
          <p className="text-sm text-gray-300">This will soft-delete <b>{deleting.user?.fullName}</b> and deactivate their login. Assigned members are kept as members, just unlinked from this trainer.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleting(null)}>Cancel</Button>
            <Button variant="danger" disabled={saving} onClick={confirmDelete}>{saving ? 'Deleting…' : 'Delete'}</Button>
          </div>
        </Modal>
      )}

      {assigning && (
        <Modal title={`Assign member to ${assigning.user?.fullName || ''}`} onClose={() => setAssigning(null)}>
          <form onSubmit={submitAssign} className="space-y-3">
            <Field label="Member (active members only)">
              <select className={inputCls} value={selectedMember} onChange={(e) => setSelectedMember(e.target.value)} required>
                <option value="">Select a member…</option>
                {memberOptions.map((m) => (
                  <option key={m.id} value={m.id}>{m.user?.fullName} ({m.membershipId})</option>
                ))}
              </select>
            </Field>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setAssigning(null)}>Cancel</Button>
              <Button type="submit" disabled={saving || !selectedMember}>{saving ? 'Assigning…' : 'Assign Member'}</Button>
            </div>
          </form>
        </Modal>
      )}

      {viewing && (
        <Modal title={`Members — ${viewing.user?.fullName || ''}`} onClose={() => setViewing(null)} wide>
          {assignedLoading ? <Spinner label="Loading assigned members…" /> : assigned.length === 0 ? (
            <Empty message="No members assigned to this trainer yet." />
          ) : (
            <ul className="space-y-2">
              {assigned.map((row) => {
                const m = row.member || row;
                return (
                  <li key={m.id} className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-950 p-3 text-sm">
                    <div>
                      <div className="font-medium">{m.user?.fullName || `Member #${m.id}`}</div>
                      <div className="text-xs text-gray-400">{m.membershipId || ''} · {m.user?.email || ''}</div>
                    </div>
                    <Button variant="ghost" onClick={() => unassign(m.id)}>Unassign</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Modal>
      )}
    </div>
  );
}
