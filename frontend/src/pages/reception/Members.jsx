// Receptionist members — search, register a new member, view details.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/client';
import { Avatar, Badge, Button, Card, Empty, Field, PageHeader, Spinner, Table, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const tone = (s) => ({ ACTIVE: 'green', EXPIRED: 'red', SUSPENDED: 'amber', INACTIVE: 'gray' }[s] || 'gray');

export default function ReceptionMembers() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [members, setMembers] = useState([]);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') || '');
  // Layout search pill navigates here with ?q= — honour it.
  useEffect(() => { const q = searchParams.get('q'); if (q != null) setSearch(q); }, [searchParams]);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [form, setForm] = useState({ fullName: '', email: '', password: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async (q = '') => {
    try {
      const { data } = await api.get(`/members${q ? `?search=${encodeURIComponent(q)}` : '?limit=100'}`);
      setMembers(list(data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  useEffect(() => {
    const t = setTimeout(() => { setLoading(true); load(search.trim()); }, 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const openMember = async (m) => {
    setSelected(m);
    setDetailLoading(true);
    try {
      const { data } = await api.get(`/members/${m.id}`);
      setSelected(data);
    } catch (e) {
      setMsg(errMsg(e));
    } finally {
      setDetailLoading(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setSaving(true);
    try {
      const { data } = await api.post('/members', {
        email: form.email,
        password: form.password,
        fullName: form.fullName,
        phone: form.phone || undefined,
      });
      setMsg(`Member registered — Membership ID: ${data.membershipId || data.member?.membershipId || ''}`);
      setForm({ fullName: '', email: '', password: '', phone: '' });
      await load(search.trim());
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading && members.length === 0) return <Spinner label="Loading members…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const filtered = members.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (m.user?.fullName || '').toLowerCase().includes(q) || (m.membershipId || '').toLowerCase().includes(q) || (m.user?.phone || '').toLowerCase().includes(q) || (m.user?.email || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <PageHeader title={`Members (${members.length})`} subtitle="Search, register a new member, and view member details." />

      <Card>
        <h2 className="text-lg font-semibold">Register new member</h2>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input className={inputCls} required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Email"><input type="email" className={inputCls} required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Temporary password"><input type="password" className={inputCls} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Share with the member to log in" /></Field>
          <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? 'Registering…' : 'Register member'}</Button></div>
        </form>
        {msg && <p className="mt-3 text-sm text-gray-300">{msg}</p>}
      </Card>

      <Card>
        <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, membership ID, email or phone…" />
        {filtered.length === 0 ? <Empty message="No members found." /> : (
          <Table headers={['Member', 'Membership ID', 'Status', 'Joined']}>
            {filtered.map((m) => (
              <tr key={m.id} onClick={() => openMember(m)} className={`cursor-pointer border-b border-gray-800/60 hover:bg-white/[0.03] ${selected?.id === m.id ? 'bg-gray-800/60' : ''}`}>
                <td className="py-2.5 pr-3"><div className="flex items-center gap-3"><Avatar name={m.user?.fullName || '?'} /><div><div className="font-medium">{m.user?.fullName || '—'}</div><div className="text-xs text-gray-500">{m.user?.email || ''} · {m.user?.phone || ''}</div></div></div></td>
                <td className="py-2.5 pr-3 font-mono text-xs">{m.membershipId}</td>
                <td className="py-2.5 pr-3"><Badge tone={tone(m.status)}>{m.status || '—'}</Badge></td>
                <td className="py-2.5">{formatDate(m.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {selected && (
        <Card>
          {detailLoading ? <Spinner label="Loading member…" /> : (
            <>
              <div className="flex items-start justify-between">
                <h2 className="text-lg font-semibold">{selected.user?.fullName}</h2>
                <button onClick={() => setSelected(null)} className="text-sm text-gray-400 hover:text-white">Close</button>
              </div>
              <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                <div><span className="text-gray-400">Membership ID</span><div className="font-mono">{selected.membershipId}</div></div>
                <div><span className="text-gray-400">Email</span><div>{selected.user?.email || '—'}</div></div>
                <div><span className="text-gray-400">Phone</span><div>{selected.user?.phone || '—'}</div></div>
                <div><span className="text-gray-400">Status</span><div><Badge tone={tone(selected.status)}>{selected.status || '—'}</Badge></div></div>
                <div><span className="text-gray-400">Date of birth</span><div>{selected.dateOfBirth ? formatDate(selected.dateOfBirth) : '—'}</div></div>
                <div><span className="text-gray-400">Gender</span><div>{selected.gender || '—'}</div></div>
                <div><span className="text-gray-400">Height / Weight</span><div>{selected.heightCm ?? '—'} cm / {selected.weightKg ?? '—'} kg</div></div>
                <div><span className="text-gray-400">Fitness goal</span><div>{selected.fitnessGoal || '—'}</div></div>
                <div className="sm:col-span-2"><span className="text-gray-400">Address</span><div>{selected.address || '—'}</div></div>
                <div><span className="text-gray-400">Trainer</span><div>{selected.trainer?.user?.fullName || 'Not assigned'}</div></div>
                <div><span className="text-gray-400">Member since</span><div>{formatDate(selected.createdAt)}</div></div>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
