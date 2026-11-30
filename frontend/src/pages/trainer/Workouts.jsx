// Trainer workout plans — create a plan with exercises + my plans list.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

export default function TrainerWorkouts() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState({ title: '', description: '', level: 'BEGINNER', goal: '', durationWeeks: '' });
  const [exercises, setExercises] = useState([{ name: '', sets: '', reps: '', durationSec: '' }]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/workouts');
      setPlans(list(data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const myId = user?.trainer?.id;
  const myPlans = myId ? plans.filter((p) => p.trainerId === myId || p.trainer?.id === myId) : plans;

  const setEx = (i, key, value) => setExercises((xs) => xs.map((x, j) => (j === i ? { ...x, [key]: value } : x)));

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    const clean = exercises.filter((x) => x.name.trim()).map((x) => ({
      name: x.name.trim(),
      sets: x.sets ? Number(x.sets) : undefined,
      reps: x.reps ? Number(x.reps) : undefined,
      durationSec: x.durationSec ? Number(x.durationSec) : undefined,
    }));
    if (!clean.length) { setMsg('Add at least one exercise.'); return; }
    setSaving(true);
    try {
      await api.post('/workouts', {
        title: form.title,
        description: form.description || undefined,
        level: form.level,
        goal: form.goal || undefined,
        durationWeeks: form.durationWeeks ? Number(form.durationWeeks) : undefined,
        exercises: clean,
      });
      setMsg('Workout plan created ✓ — it is now visible to members.');
      setForm({ title: '', description: '', level: 'BEGINNER', goal: '', durationWeeks: '' });
      setExercises([{ name: '', sets: '', reps: '', durationSec: '' }]);
      await load();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const removePlan = async (id) => {
    if (!window.confirm('Deactivate this workout plan?')) return;
    try {
      await api.delete(`/workouts/${id}`);
      await load();
    } catch (e) {
      setMsg(errMsg(e));
    }
  };

  if (loading) return <Spinner label="Loading workout plans…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Workout Plans</h1>
      <p className="text-sm text-gray-400">Plans you create are visible to all members — assignment is implicit.</p>

      <Card>
        <h2 className="text-lg font-semibold">Create workout plan</h2>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Fat Loss — Beginner" /></Field>
            <Field label="Goal"><input className={inputCls} value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="e.g. Fat loss" /></Field>
            <Field label="Level">
              <select className={inputCls} value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </Field>
            <Field label="Duration (weeks)"><input type="number" min="1" className={inputCls} value={form.durationWeeks} onChange={(e) => setForm({ ...form, durationWeeks: e.target.value })} /></Field>
            <Field label="Description" className="sm:col-span-2"><input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium text-gray-200">Exercises</div>
            <div className="space-y-2">
              {exercises.map((ex, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <input className={`${inputCls} col-span-2 sm:col-span-2`} value={ex.name} onChange={(e) => setEx(i, 'name', e.target.value)} placeholder="Exercise name" />
                  <input type="number" min="0" className={inputCls} value={ex.sets} onChange={(e) => setEx(i, 'sets', e.target.value)} placeholder="Sets" />
                  <input type="number" min="0" className={inputCls} value={ex.reps} onChange={(e) => setEx(i, 'reps', e.target.value)} placeholder="Reps" />
                  <div className="flex gap-2">
                    <input type="number" min="0" className={inputCls} value={ex.durationSec} onChange={(e) => setEx(i, 'durationSec', e.target.value)} placeholder="Secs" />
                    <Button variant="ghost" onClick={() => setExercises((xs) => xs.filter((_, j) => j !== i))} disabled={exercises.length === 1}>✕</Button>
                  </div>
                </div>
              ))}
            </div>
            <Button variant="secondary" className="mt-2" onClick={() => setExercises((xs) => [...xs, { name: '', sets: '', reps: '', durationSec: '' }])}>+ Add exercise</Button>
          </div>
          <Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create plan'}</Button>
          {msg && <p className="text-sm text-gray-300">{msg}</p>}
        </form>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">My plans ({myPlans.length})</h2>
        {myPlans.length === 0 ? <Empty message="You have not created any workout plans yet." /> : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {myPlans.map((p) => (
              <div key={p.id} className="rounded-xl border border-gray-800 bg-gray-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{p.title}</div>
                  <div className="flex gap-2">{p.level && <Badge tone="blue">{p.level}</Badge>}{p.isActive === false && <Badge tone="gray">Inactive</Badge>}</div>
                </div>
                {p.goal && <p className="mt-1 text-xs text-gray-400">Goal: {p.goal}</p>}
                <p className="mt-1 text-xs text-gray-500">{p.durationWeeks ? `${p.durationWeeks} weeks · ` : ''}{p._count?.exercises ?? p.exercises?.length ?? 0} exercises · Created {formatDate(p.createdAt)}</p>
                <ul className="mt-2 space-y-1 text-sm text-gray-300">
                  {(p.exercises || []).map((ex) => <li key={ex.id || ex.name}>• {ex.name} — {ex.sets ?? '—'} × {ex.reps ?? '—'}{ex.durationSec ? ` · ${ex.durationSec}s` : ''}</li>)}
                </ul>
                <Button variant="danger" className="mt-3" onClick={() => removePlan(p.id)}>Deactivate</Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
