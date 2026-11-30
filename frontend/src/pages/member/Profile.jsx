// Member profile — view and edit own details.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Button, Card, Field, Spinner, formatDate, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export default function MemberProfile() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ fullName: '', phone: '', dateOfBirth: '', gender: '', address: '', heightCm: '', weightKg: '', fitnessGoal: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/members/me/profile');
      setProfile(data);
      setForm({
        fullName: data.user?.fullName || '',
        phone: data.user?.phone || '',
        dateOfBirth: toDateInput(data.dateOfBirth),
        gender: data.gender || '',
        address: data.address || '',
        heightCm: data.heightCm ?? '',
        weightKg: data.weightKg ?? '',
        fitnessGoal: data.fitnessGoal || '',
      });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setSaving(true);
    try {
      const { data } = await api.put('/members/me/profile', {
        fullName: form.fullName,
        phone: form.phone,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender || null,
        address: form.address || null,
        heightCm: form.heightCm === '' ? null : Number(form.heightCm),
        weightKg: form.weightKg === '' ? null : Number(form.weightKg),
        fitnessGoal: form.fitnessGoal || null,
      });
      setProfile(data);
      setMsg('Profile updated ✓');
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading profile…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Profile</h1>
      <Card>
        <div className="flex flex-wrap gap-6 text-sm">
          <div><span className="text-gray-400">Membership ID</span><div className="font-mono font-semibold">{profile?.membershipId || '—'}</div></div>
          <div><span className="text-gray-400">Email</span><div>{profile?.user?.email || '—'}</div></div>
          <div><span className="text-gray-400">Status</span><div>{profile?.status || '—'}</div></div>
          <div><span className="text-gray-400">Member since</span><div>{formatDate(profile?.createdAt)}</div></div>
          {profile?.trainer && <div><span className="text-gray-400">Trainer</span><div>{profile.trainer?.user?.fullName || '—'}</div></div>}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Edit details</h2>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Full name"><input className={inputCls} required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit mobile" /></Field>
          <Field label="Date of birth"><input type="date" className={inputCls} value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} /></Field>
          <Field label="Gender">
            <select className={inputCls} value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
              <option value="">— Select —</option><option value="MALE">Male</option><option value="FEMALE">Female</option><option value="OTHER">Other</option>
            </select>
          </Field>
          <Field label="Height (cm)"><input type="number" step="0.1" min="0" className={inputCls} value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} /></Field>
          <Field label="Weight (kg)"><input type="number" step="0.1" min="0" className={inputCls} value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} /></Field>
          <Field label="Fitness goal" className="sm:col-span-2"><input className={inputCls} value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} placeholder="e.g. Lose 5 kg, build strength" /></Field>
          <Field label="Address" className="sm:col-span-2"><textarea rows={2} className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button></div>
        </form>
        {msg && <p className="mt-3 text-sm text-gray-300">{msg}</p>}
      </Card>
    </div>
  );
}
