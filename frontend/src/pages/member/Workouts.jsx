// Member workouts — browse plans, log a workout, view my logs.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, Spinner, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

export default function MemberWorkouts() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [plans, setPlans] = useState([]);
  const [logs, setLogs] = useState([]);
  const [form, setForm] = useState({ planId: '', exerciseName: '', setsDone: '', repsDone: '', durationSec: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const [p, l] = await Promise.all([api.get('/workouts'), api.get('/workouts/logs/me')]);
      setPlans(list(p.data));
      setLogs(list(l.data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const selectedPlan = plans.find((p) => String(p.id) === String(form.planId));

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    setSaving(true);
    try {
      await api.post('/workouts/log', {
        planId: form.planId ? Number(form.planId) : undefined,
        exerciseName: form.exerciseName,
        setsDone: form.setsDone ? Number(form.setsDone) : undefined,
        repsDone: form.repsDone ? Number(form.repsDone) : undefined,
        durationSec: form.durationSec ? Number(form.durationSec) : undefined,
      });
      setMsg('Workout logged ✓');
      setForm({ planId: '', exerciseName: '', setsDone: '', repsDone: '', durationSec: '' });
      await load();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading workouts…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Workouts</h1>

      <Card>
        <h2 className="text-lg font-semibold">Log a workout</h2>
        <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Workout plan">
            <select className={inputCls} value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
              <option value="">— No plan / custom —</option>
              {plans.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </Field>
          <Field label="Exercise name">
            <input className={inputCls} required value={form.exerciseName} list="plan-exercises"
              onChange={(e) => setForm({ ...form, exerciseName: e.target.value })} placeholder="e.g. Bench Press" />
            <datalist id="plan-exercises">
              {(selectedPlan?.exercises || []).map((ex) => <option key={ex.id || ex.name} value={ex.name} />)}
            </datalist>
          </Field>
          <Field label="Sets done"><input type="number" min="0" className={inputCls} value={form.setsDone} onChange={(e) => setForm({ ...form, setsDone: e.target.value })} /></Field>
          <Field label="Reps done"><input type="number" min="0" className={inputCls} value={form.repsDone} onChange={(e) => setForm({ ...form, repsDone: e.target.value })} /></Field>
          <Field label="Duration (seconds)"><input type="number" min="0" className={inputCls} value={form.durationSec} onChange={(e) => setForm({ ...form, durationSec: e.target.value })} /></Field>
          <div className="flex items-end"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Log workout'}</Button></div>
        </form>
        {msg && <p className="mt-3 text-sm text-gray-300">{msg}</p>}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Workout plans</h2>
        {plans.length === 0 ? <Empty message="No workout plans available yet. Ask your trainer." /> : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="rounded-xl border border-gray-800 bg-gray-950 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{p.title}</div>
                  {p.level && <Badge tone="blue">{p.level}</Badge>}
                </div>
                {p.goal && <p className="mt-1 text-xs text-gray-400">Goal: {p.goal}</p>}
                {p.description && <p className="mt-1 text-sm text-gray-400">{p.description}</p>}
                <p className="mt-1 text-xs text-gray-500">By {p.trainer?.user?.fullName || 'Trainer'} · {p.durationWeeks ? `${p.durationWeeks} weeks` : ''}</p>
                {(p.exercises || []).length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm text-gray-300">
                    {p.exercises.map((ex) => (
                      <li key={ex.id || ex.name}>• {ex.name} — {ex.sets ?? '—'} sets × {ex.reps ?? '—'} reps{ex.durationSec ? ` · ${ex.durationSec}s` : ''}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">My workout logs</h2>
        {logs.length === 0 ? <Empty message="No workouts logged yet." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Date</th><th>Exercise</th><th>Plan</th><th>Sets</th><th>Reps</th><th>Duration</th></tr></thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b border-gray-800/60">
                    <td className="py-2">{formatDate(l.createdAt || l.loggedAt)}</td>
                    <td>{l.exerciseName}</td>
                    <td>{l.plan?.title || '—'}</td>
                    <td>{l.setsDone ?? '—'}</td>
                    <td>{l.repsDone ?? '—'}</td>
                    <td>{l.durationSec != null ? `${l.durationSec}s` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
