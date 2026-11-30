// Member progress — log weight/height/body-fat, summary, weight chart, BMI — FitManager Pro style.
import { useEffect, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../api/client';
import { Button, Card, Empty, Field, PageHeader, Spinner, StatCard, Table, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

export default function MemberProgress() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState(null);
  const [form, setForm] = useState({ weightKg: '', heightCm: '', bodyFatPct: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const load = async () => {
    try {
      const [e, s] = await Promise.all([api.get('/progress/me'), api.get('/progress/summary')]);
      setEntries(list(e.data));
      setSummary(s.data);
    } catch (err) {
      setError(errMsg(err));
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
      await api.post('/progress', {
        weightKg: form.weightKg ? Number(form.weightKg) : undefined,
        heightCm: form.heightCm ? Number(form.heightCm) : undefined,
        bodyFatPct: form.bodyFatPct ? Number(form.bodyFatPct) : undefined,
        notes: form.notes || undefined,
      });
      setMsg('Progress logged ✓');
      setForm({ weightKg: '', heightCm: '', bodyFatPct: '', notes: '' });
      await load();
    } catch (err) {
      setMsg(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading progress…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const sorted = [...entries].sort((a, b) => new Date(a.recordedOn || a.createdAt) - new Date(b.recordedOn || b.createdAt));
  const chartData = sorted.filter((x) => x.weightKg != null).map((x) => ({
    date: new Date(x.recordedOn || x.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    weightKg: Number(x.weightKg),
  }));
  const latest = summary?.latest || sorted[sorted.length - 1];

  return (
    <div className="space-y-5">
      <PageHeader title="My Progress" subtitle="Track your weight, BMI and body fat over time." />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Latest weight" value={latest?.weightKg != null ? `${latest.weightKg} kg` : '—'} sub={latest ? formatDate(latest.recordedOn || latest.createdAt) : 'No entries yet'} />
        <StatCard label="BMI" value={latest?.bmi ?? '—'} accent="text-sky-400" sub={summary?.bmiCategory || ''} />
        <StatCard label="BMI category" value={summary?.bmiCategory || '—'} accent="text-amber-400" sub="Underweight < 18.5 · Normal 18.5–25 · Overweight 25–30" />
        <StatCard label="Weight change" value={summary?.weightChangeKg == null ? '—' : `${summary.weightChangeKg > 0 ? '+' : ''}${summary.weightChangeKg} kg`} sub={`Over ${summary?.periodDays ?? 30} days`} accent={summary?.weightChangeKg > 0 ? 'text-red-400' : 'text-emerald-400'} />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <h2 className="text-base font-bold">Log progress</h2>
          <form onSubmit={submit} className="mt-4 space-y-4">
            <Field label="Weight (kg)"><input type="number" step="0.1" min="0" className={inputCls} value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} placeholder="e.g. 72.5" /></Field>
            <Field label="Height (cm)"><input type="number" step="0.1" min="0" className={inputCls} value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} placeholder="e.g. 175" /></Field>
            <Field label="Body fat (%)"><input type="number" step="0.1" min="0" max="100" className={inputCls} value={form.bodyFatPct} onChange={(e) => setForm({ ...form, bodyFatPct: e.target.value })} placeholder="e.g. 18" /></Field>
            <Field label="Notes"><input className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional note" /></Field>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save progress'}</Button>
            {msg && <p className="text-sm text-gray-300">{msg}</p>}
            <p className="text-xs text-gray-500">At least one of weight, height or body fat is required.</p>
          </form>
        </Card>

        <Card className="lg:col-span-3">
          <h2 className="text-base font-bold">Weight over time</h2>
          {chartData.length === 0 ? <Empty message="No weight entries yet — log your first one." /> : (
            <div className="mt-4 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                  <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" stroke="#9ca3af" fontSize={12} />
                  <YAxis stroke="#9ca3af" fontSize={12} domain={['auto', 'auto']} unit=" kg" />
                  <Tooltip contentStyle={{ backgroundColor: '#111827', border: '1px solid #374151', borderRadius: 10 }} />
                  <Line type="monotone" dataKey="weightKg" stroke="#39FF14" strokeWidth={2.5} dot={{ r: 3, fill: '#39FF14' }} activeDot={{ r: 5 }} name="Weight (kg)" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <h2 className="text-base font-bold">History</h2>
        {entries.length === 0 ? <Empty message="No progress entries yet." /> : (
          <Table headers={['Date', 'Weight', 'Height', 'Body fat', 'BMI', 'Notes']}>
            {[...entries].reverse().map((x) => (
              <tr key={x.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                <td className="py-2.5 pr-3">{formatDate(x.recordedOn || x.createdAt)}</td>
                <td className="py-2.5 pr-3 font-medium">{x.weightKg != null ? `${x.weightKg} kg` : '—'}</td>
                <td className="py-2.5 pr-3">{x.heightCm != null ? `${x.heightCm} cm` : '—'}</td>
                <td className="py-2.5 pr-3">{x.bodyFatPct != null ? `${x.bodyFatPct}%` : '—'}</td>
                <td className="py-2.5 pr-3">{x.bmi ?? '—'}</td>
                <td className="py-2.5 text-gray-400">{x.notes || '—'}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}
