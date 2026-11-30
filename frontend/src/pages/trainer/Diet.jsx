// Trainer diet plans — create a diet plan for a member + my plans list.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Button, Card, Empty, Field, PageHeader, Spinner, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];

export default function TrainerDiet() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState({ memberId: '', title: '', goal: '', dailyCalories: '', notes: '' });
  const [meals, setMeals] = useState([{ mealType: 'BREAKFAST', name: '', items: '', calories: '' }]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const [m, d] = await Promise.all([api.get('/trainers/me/members'), api.get('/diet')]);
      setMembers(list(m.data));
      setPlans(list(d.data));
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const setMeal = (i, key, value) => setMeals((ms) => ms.map((x, j) => (j === i ? { ...x, [key]: value } : x)));

  const submit = async (e) => {
    e.preventDefault();
    setMsg('');
    const clean = meals.filter((m) => m.name.trim()).map((m) => ({
      mealType: m.mealType,
      name: m.name.trim(),
      items: m.items || undefined,
      calories: m.calories ? Number(m.calories) : undefined,
    }));
    if (!clean.length) { setMsg('Add at least one meal.'); return; }
    setSaving(true);
    try {
      await api.post('/diet', {
        memberId: Number(form.memberId),
        title: form.title,
        goal: form.goal || undefined,
        dailyCalories: form.dailyCalories ? Number(form.dailyCalories) : undefined,
        notes: form.notes || undefined,
        meals: clean,
      });
      setMsg('Diet plan created.');
      setForm({ memberId: '', title: '', goal: '', dailyCalories: '', notes: '' });
      setMeals([{ mealType: 'BREAKFAST', name: '', items: '', calories: '' }]);
      await load();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const removePlan = async (id) => {
    if (!window.confirm('Delete this diet plan?')) return;
    try {
      await api.delete(`/diet/${id}`);
      await load();
    } catch (e) {
      setMsg(errMsg(e));
    }
  };

  if (loading) return <Spinner label="Loading diet plans…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-6">
      <PageHeader title="Diet Plans" subtitle="Create a diet plan for a member — meals, calories and goals in one place." />

      <Card>
        <h2 className="text-lg font-semibold">Create diet plan</h2>
        <form onSubmit={submit} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Member">
              <select className={inputCls} required value={form.memberId} onChange={(e) => setForm({ ...form, memberId: e.target.value })}>
                <option value="">— Select member —</option>
                {members.map((m) => <option key={m.id} value={m.id}>{m.user?.fullName || m.membershipId} ({m.membershipId})</option>)}
              </select>
            </Field>
            <Field label="Title"><input className={inputCls} required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Weight Loss Plan" /></Field>
            <Field label="Goal"><input className={inputCls} value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="e.g. Fat loss" /></Field>
            <Field label="Daily calories (kcal)"><input type="number" min="0" className={inputCls} value={form.dailyCalories} onChange={(e) => setForm({ ...form, dailyCalories: e.target.value })} /></Field>
            <Field label="Notes" className="sm:col-span-2"><input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium text-gray-200">Meals</div>
            <div className="space-y-2">
              {meals.map((m, i) => (
                <div key={i} className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <select className={inputCls} value={m.mealType} onChange={(e) => setMeal(i, 'mealType', e.target.value)}>
                    {MEAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input className={inputCls} value={m.name} onChange={(e) => setMeal(i, 'name', e.target.value)} placeholder="Meal name" />
                  <input className={`${inputCls} col-span-2 sm:col-span-1`} value={m.items} onChange={(e) => setMeal(i, 'items', e.target.value)} placeholder="Items (comma separated)" />
                  <input type="number" min="0" className={inputCls} value={m.calories} onChange={(e) => setMeal(i, 'calories', e.target.value)} placeholder="Kcal" />
                  <Button variant="ghost" onClick={() => setMeals((xs) => xs.filter((_, j) => j !== i))} disabled={meals.length === 1}>Remove</Button>
                </div>
              ))}
            </div>
            <Button variant="secondary" className="mt-2" onClick={() => setMeals((xs) => [...xs, { mealType: 'LUNCH', name: '', items: '', calories: '' }])}>+ Add meal</Button>
          </div>
          <Button type="submit" disabled={saving}>{saving ? 'Creating…' : 'Create diet plan'}</Button>
          {msg && <p className="text-sm text-gray-300">{msg}</p>}
        </form>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Diet plans ({plans.length})</h2>
        {plans.length === 0 ? <Empty message="No diet plans yet." /> : (
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {plans.map((p) => (
              <div key={p.id} className="glass glass-hover p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold">{p.title}</div>
                  {p.isActive === false && <Badge tone="gray">Inactive</Badge>}
                </div>
                <p className="mt-1 text-xs text-gray-400">For {p.member?.user?.fullName || `member #${p.memberId}`} · {p.goal || ''} · {p.dailyCalories ? `${p.dailyCalories} kcal/day` : ''} · {formatDate(p.createdAt)}</p>
                <ul className="mt-2 space-y-1 text-sm text-gray-300">
                  {(p.meals || []).map((m) => <li key={m.id || m.name}>• <span className="text-neon-soft">{m.mealType}</span> — {m.name}{m.calories != null ? ` (${m.calories} kcal)` : ''}</li>)}
                </ul>
                <Button variant="danger" className="mt-3" onClick={() => removePlan(p.id)}>Delete</Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
