// Member workouts — browse plans, log a workout, view my logs — FitManager Pro style.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, PageHeader, Spinner, Table, formatDate, inputCls } from '../../components/ui';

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
    <div className="space-y-5">
      <PageHeader title="My Workouts" subtitle={`${plans.length} plan${plans.length === 1 ? '' : 's'} available · ${logs.length} workout${logs.length === 1 ? '' : 's'} logged`} />

      <Card>
        <h2 className="text-base font-bold">Log a workout</h2>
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
        <h2 className="text-base font-bold">Workout plans</h2>
        {plans.length === 0 ? <Empty message="No workout plans available yet. Ask your trainer." /> : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="glass glass-hover rounded-xl p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{p.title}</div>
                  {p.level && <Badge tone="blue">{p.level}</Badge>}
                </div>
                {p.goal && <p className="mt-1 text-xs text-neon-soft">Goal: {p.goal}</p>}
                {p.description && <p className="mt-1 text-sm text-gray-400">{p.description}</p>}
                <p className="mt-1 text-xs text-gray-500">By {p.trainer?.user?.fullName || 'Trainer'} · {p.durationWeeks ? `${p.durationWeeks} weeks` : ''}</p>
                {(p.exercises || []).length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm text-gray-300">
                    {p.exercises.map((ex) => (
                      <li key={ex.id || ex.name}><span className="text-neon-soft">•</span> {ex.name} — {ex.sets ?? '—'} sets × {ex.reps ?? '—'} reps{ex.durationSec ? ` · ${ex.durationSec}s` : ''}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-base font-bold">My workout logs</h2>
        {logs.length === 0 ? <Empty message="No workouts logged yet." /> : (
          <Table headers={['Date', 'Exercise', 'Plan', 'Sets', 'Reps', 'Duration']}>
            {logs.map((l) => (
              <tr key={l.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                <td className="py-2.5 pr-3">{formatDate(l.createdAt || l.loggedAt)}</td>
                <td className="py-2.5 pr-3 font-medium">{l.exerciseName}</td>
                <td className="py-2.5 pr-3 text-gray-300">{l.plan?.title || '—'}</td>
                <td className="py-2.5 pr-3">{l.setsDone ?? '—'}</td>
                <td className="py-2.5 pr-3">{l.repsDone ?? '—'}</td>
                <td className="py-2.5">{l.durationSec != null ? `${l.durationSec}s` : '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
