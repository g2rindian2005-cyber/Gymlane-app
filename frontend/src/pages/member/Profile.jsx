// Member profile — view and edit own details — FitManager Pro style.
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';
import { Avatar, Badge, Button, Card, Field, PageHeader, Spinner, formatDate, inputCls } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');

export default function MemberProfile() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ fullName: '', phone: '', dateOfBirth: '', gender: '', address: '', heightCm: '', weightKg: '', fitnessGoal: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  // Timer for the auto-back after a successful save — cleared on unmount
  // so a stray navigation never fires after leaving the page.
  const backTimerRef = useRef(null);
  useEffect(() => () => {
    if (backTimerRef.current) clearTimeout(backTimerRef.current);
  }, []);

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
      setMsg('Profile updated ✓ — going back…');
      // Auto-back: show the success message briefly, then return to the
      // previous page. If the form was opened directly (no previous page
      // in history), fall back to the member dashboard instead.
      if (backTimerRef.current) clearTimeout(backTimerRef.current);
      backTimerRef.current = setTimeout(() => {
        backTimerRef.current = null;
        if (window.history.length > 1) navigate(-1);
        else navigate('/member');
      }, 1500);
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading profile…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-5">
      <PageHeader title="My Profile" subtitle="Your membership details and personal information." />

      <Card>
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={profile?.user?.fullName || '?'} size="h-16 w-16 text-xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-extrabold tracking-tight">{profile?.user?.fullName || '—'}</h2>
              {profile?.status && <Badge tone={profile.status === 'ACTIVE' ? 'green' : 'gray'}>{profile.status}</Badge>}
            </div>
            <p className="mt-0.5 text-sm text-gray-400">{profile?.user?.email || '—'}</p>
          </div>
        </div>
        <div className="mt-5 grid gap-4 border-t border-white/10 pt-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><span className="text-xs text-gray-400">Membership ID</span><div className="mt-0.5 font-mono font-semibold text-neon-soft">{profile?.membershipId || '—'}</div></div>
          <div><span className="text-xs text-gray-400">Member since</span><div className="mt-0.5 font-medium">{formatDate(profile?.createdAt)}</div></div>
          <div><span className="text-xs text-gray-400">Trainer</span><div className="mt-0.5 font-medium">{profile?.trainer?.user?.fullName || '—'}</div></div>
          <div><span className="text-xs text-gray-400">Fitness goal</span><div className="mt-0.5 font-medium">{profile?.fitnessGoal || form.fitnessGoal || '—'}</div></div>
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-bold">Edit details</h2>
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
          <div className="sm:col-span-2">
            <Field label="Fitness goal"><input className={inputCls} value={form.fitnessGoal} onChange={(e) => setForm({ ...form, fitnessGoal: e.target.value })} placeholder="e.g. Lose 5 kg, build strength" /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Address"><textarea rows={2} className={inputCls} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          </div>
          <div className="sm:col-span-2"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save profile'}</Button></div>
        </form>
        {msg && <p className="mt-3 text-sm text-gray-300">{msg}</p>}
      </Card>
    </div>
  );
}
