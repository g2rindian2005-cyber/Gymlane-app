// Member diet plans — meals grouped by type — FitManager Pro style.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Badge, Card, Empty, PageHeader, Spinner, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const MEAL_ORDER = ['BREAKFAST', 'LUNCH', 'SNACK', 'DINNER'];

function parseItems(items) {
  if (items == null) return '';
  if (typeof items === 'string') {
    try {
      const parsed = JSON.parse(items);
      return Array.isArray(parsed) ? parsed.join(', ') : items;
    } catch {
      return items;
    }
  }
  return Array.isArray(items) ? items.join(', ') : String(items);
}

export default function MemberDiet() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [plans, setPlans] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/diet');
        setPlans(list(data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading diet plans…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  return (
    <div className="space-y-5">
      <PageHeader title="My Diet Plans" subtitle={plans.length ? `${plans.length} plan${plans.length === 1 ? '' : 's'} assigned to you` : 'Your assigned meal plans'} />
      {plans.length === 0 ? (
        <Card><Empty message="No diet plan assigned yet. Ask your trainer for one." /></Card>
      ) : (
        plans.map((p) => {
          const meals = [...(p.meals || [])].sort(
            (a, b) => MEAL_ORDER.indexOf(a.mealType) - MEAL_ORDER.indexOf(b.mealType),
          );
          const totalCal = meals.reduce((sum, m) => sum + (Number(m.calories) || 0), 0);
          return (
            <Card key={p.id}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold">{p.title}</h2>
                  <p className="mt-0.5 text-sm text-gray-400">{p.goal ? `Goal: ${p.goal} · ` : ''}Created {formatDate(p.createdAt)}</p>
                </div>
                <div className="flex gap-2">
                  {p.isActive === false && <Badge tone="gray">Inactive</Badge>}
                  <Badge tone="orange">{p.dailyCalories ? `${p.dailyCalories} kcal/day` : `${totalCal} kcal from meals`}</Badge>
                </div>
              </div>
              {p.notes && <p className="mt-2 text-sm text-gray-400">{p.notes}</p>}
              {meals.length === 0 ? <Empty message="No meals in this plan yet." /> : (
                <div className="mt-4 grid gap-3 md:grid-cols-2">
                  {MEAL_ORDER.map((type) => {
                    const group = meals.filter((m) => m.mealType === type);
                    if (!group.length) return null;
                    return (
                      <div key={type} className="glass glass-hover rounded-xl p-4">
                        <div className="text-xs font-semibold uppercase tracking-wide text-neon-soft">{type}</div>
                        <ul className="mt-2 space-y-2 text-sm">
                          {group.map((m) => (
                            <li key={m.id || m.name}>
                              <span className="font-medium">{m.name}</span>
                              {m.calories != null && <span className="text-gray-400"> · {m.calories} kcal</span>}
                              {parseItems(m.items) && <div className="text-gray-400">{parseItems(m.items)}</div>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })
      )}
    </div>
  );
}
