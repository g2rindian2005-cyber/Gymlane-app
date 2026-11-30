// Member attendance — "kitne din gym gaya": real data from /attendance/me.
// Stats (this month / total / streaks / consistency), a tappable month
// calendar (attended / missed / Sunday rest day), weekly bars and the
// recent-visits list. All values come from the live API — no sample data.
import { useEffect, useMemo, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Card, Empty, Spinner, StatCard, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

function SIcon({ d }) {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const IC = {
  calendar: 'M8 7V3m8 4V3M3 11h18M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
  check: 'M20 6L9 17l-5-5',
  flame: 'M12 2c1 4-4 5-4 9a4 4 0 008 0c0-1-.5-2-1-2.5C15 10 15 12 12 12c-2 0-2-1.5-1.5-3.5C10 7 11 4 12 2z',
  clock: 'M12 6v6l4 2M12 22a10 10 0 110-20 10 10 0 010 20z',
  target: 'M12 22a10 10 0 110-20 10 10 0 010 20zM12 18a6 6 0 100-12 6 6 0 000 12zM12 14a2 2 0 100-4 2 2 0 000 4z',
  trophy: 'M8 21h8M12 17v4M7 4h10v6a5 5 0 01-10 0V4zM7 6H4a1 1 0 00-1 1c0 2 1.5 3.5 4 3.5M17 6h3a1 1 0 011 1c0 2-1.5 3.5-4 3.5',
};

// Local date key YYYY-MM-DD (check-in times are stored as UTC instants).
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };
const sameDay = (a, b) => a && b && dayKey(a) === dayKey(b);
const isSunday = (d) => d.getDay() === 0;
const fmtTime = (iso) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—');
const fmtDur = (a, b) => {
  if (!a || !b) return '—';
  const m = Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
};

// Longest run of attended days in [from, to]; Sundays are rest days and
// neither count toward nor break a run.
function maxStreak(attended, from, to) {
  let best = 0;
  let run = 0;
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    if (isSunday(d)) continue;
    if (attended.has(dayKey(d))) { run += 1; best = Math.max(best, run); }
    else run = 0;
  }
  return best;
}

export default function MemberAttendance() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [records, setRecords] = useState([]);
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [selected, setSelected] = useState(() => new Date());

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/attendance/me', { params: { limit: 100 } });
        setRecords(list(res.data));
      } catch (e) { setError(errMsg(e)); }
      finally { setLoading(false); }
    })();
  }, []);

  const stats = useMemo(() => {
    const today = new Date();
    const attended = new Set(records.map((r) => dayKey(new Date(r.checkInAt))));
    const byDay = {};
    records.forEach((r) => { const k = dayKey(new Date(r.checkInAt)); (byDay[k] ||= []).push(r); });

    const thisMonth = records.filter((r) => {
      const d = new Date(r.checkInAt);
      return d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
    });
    const monthHours = thisMonth.reduce((s, r) => (r.checkOutAt ? s + (new Date(r.checkOutAt) - new Date(r.checkInAt)) / 3600000 : s), 0);

    // Elapsed gym days this month (excl. Sundays) → consistency.
    let elapsed = 0;
    for (let d = new Date(today.getFullYear(), today.getMonth(), 1); d <= today; d = addDays(d, 1)) {
      if (!isSunday(d)) elapsed += 1;
    }
    const consistency = elapsed ? Math.round((new Set(thisMonth.map((r) => dayKey(new Date(r.checkInAt)))).size / elapsed) * 100) : 0;

    // Current streak: walk back from today (or yesterday if not yet in).
    let streak = 0;
    let cursor = attended.has(dayKey(today)) ? new Date(today) : addDays(today, -1);
    for (let d = new Date(cursor); ; d = addDays(d, -1)) {
      if (isSunday(d)) continue;
      if (attended.has(dayKey(d))) streak += 1;
      else break;
      if (streak > 366) break;
    }
    const first = records.length ? new Date(Math.min(...records.map((r) => new Date(r.checkInAt)))) : today;
    const best = maxStreak(attended, first, today);

    // Visits per week, last 8 weeks (Mon–Sun).
    const weeks = [];
    const monday = addDays(today, -((today.getDay() + 6) % 7));
    for (let w = 7; w >= 0; w--) {
      const start = addDays(monday, -7 * w);
      let count = 0;
      for (let i = 0; i < 7; i++) if (attended.has(dayKey(addDays(start, i)))) count += 1;
      weeks.push({ label: formatDate(start, { day: 'numeric', month: 'short' }), count });
    }
    return { attended, byDay, thisMonthCount: new Set(thisMonth.map((r) => dayKey(new Date(r.checkInAt)))).size, total: attended.size, monthHours, consistency, streak, best, weeks };
  }, [records]);

  // Calendar cells for the shown month.
  const cal = useMemo(() => {
    const y = month.getFullYear();
    const m = month.getMonth();
    const first = new Date(y, m, 1);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const lead = (first.getDay() + 6) % 7; // Mon-first grid
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(y, m, d));
    return cells;
  }, [month]);

  const today = new Date();
  const selKey = dayKey(selected);
  const selRecords = stats.byDay[selKey] || [];
  const selIsFuture = selected > today && !sameDay(selected, today);
  const selState = selIsFuture ? 'upcoming' : isSunday(selected) ? 'rest' : selRecords.length ? 'attended' : 'missed';
  const recent = [...records].sort((a, b) => new Date(b.checkInAt) - new Date(a.checkInAt)).slice(0, 8);
  const monthName = month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const maxWeek = Math.max(1, ...stats.weeks.map((w) => w.count));

  if (loading) return <div className="flex min-h-[50vh] items-center justify-center"><Spinner /></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">My Attendance</h1>
          <p className="mt-1 text-sm text-gray-400">
            {user?.fullName || 'Member'}{user?.membershipId ? ` · ${user.membershipId}` : ''} — kitne din gym gaye, sab kuch yahin.
          </p>
        </div>
      </div>

      {error && <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="This month" value={stats.thisMonthCount} icon={<SIcon d={IC.calendar} />} sub={today.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} />
        <StatCard label="Total days" value={stats.total} icon={<SIcon d={IC.check} />} sub="all time" />
        <StatCard label="Current streak" value={`${stats.streak}d`} icon={<SIcon d={IC.flame} />} sub="in a row" />
        <StatCard label="Best streak" value={`${stats.best}d`} icon={<SIcon d={IC.trophy} />} sub="all time" />
        <StatCard label="Consistency" value={`${stats.consistency}%`} icon={<SIcon d={IC.target} />} sub="this month" />
        <StatCard label="Workout time" value={`${stats.monthHours.toFixed(1)}h`} icon={<SIcon d={IC.clock} />} sub="this month" />
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Calendar */}
        <Card className="p-4 sm:p-5 lg:col-span-3">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">{monthName}</h2>
            <div className="flex gap-2">
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-gray-300 hover:bg-white/5" aria-label="Previous month">‹ Prev</button>
              <button onClick={() => { const n = new Date(); setMonth(new Date(n.getFullYear(), n.getMonth(), 1)); setSelected(n); }} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-gray-300 hover:bg-white/5">Today</button>
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} disabled={month.getFullYear() === today.getFullYear() && month.getMonth() === today.getMonth()} className="rounded-lg border border-white/10 px-3 py-1.5 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-40" aria-label="Next month">Next ›</button>
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-xs font-semibold text-gray-500">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-1">{d}</div>)}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cal.map((d, i) => {
              if (!d) return <div key={i} />;
              const k = dayKey(d);
              const attendedDay = stats.attended.has(k);
              const future = d > today && !sameDay(d, today);
              const sunday = isSunday(d);
              const isToday = sameDay(d, today);
              const isSel = sameDay(d, selected);
              const state = future ? 'future' : sunday ? 'rest' : attendedDay ? 'attended' : 'missed';
              return (
                <button
                  key={k}
                  onClick={() => setSelected(d)}
                  className={`relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm font-semibold transition ${isSel ? 'ring-2 ring-neon' : ''} ${state === 'attended' ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30' : state === 'missed' ? 'bg-red-500/10 text-red-400 hover:bg-red-500/20' : state === 'rest' ? 'bg-white/[0.03] text-gray-500' : 'bg-white/[0.02] text-gray-600'}`}
                  title={state === 'attended' ? 'Attended' : state === 'missed' ? 'Missed' : state === 'rest' ? 'Rest day (Sunday)' : 'Upcoming'}
                >
                  {d.getDate()}
                  <span className="text-[10px] leading-none">{state === 'attended' ? '✓' : state === 'missed' ? '✗' : state === 'rest' ? '—' : ''}</span>
                  {isToday && <span className="absolute -top-1 -right-1 rounded-full bg-neon px-1.5 py-0.5 text-[9px] font-bold text-black">TODAY</span>}
                </button>
              );
            })}
          </div>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-gray-400">
            <span><span className="mr-1 inline-block h-3 w-3 rounded bg-emerald-500/40 align-middle" /> Attended</span>
            <span><span className="mr-1 inline-block h-3 w-3 rounded bg-red-500/30 align-middle" /> Missed</span>
            <span><span className="mr-1 inline-block h-3 w-3 rounded bg-white/10 align-middle" /> Rest day (Sunday)</span>
          </div>

          {/* Selected day detail */}
          <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-sm font-semibold text-white">{selected.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            {selState === 'attended' ? (
              <div className="mt-2 space-y-1 text-sm text-gray-300">
                {selRecords.map((r) => (
                  <p key={r.id}>Check-in <span className="font-semibold text-emerald-300">{fmtTime(r.checkInAt)}</span>{' '}· Check-out <span className="font-semibold text-emerald-300">{fmtTime(r.checkOutAt)}</span>{' '}· Duration <span className="font-semibold text-white">{fmtDur(r.checkInAt, r.checkOutAt)}</span></p>
                ))}
              </div>
            ) : selState === 'missed' ? (
              <p className="mt-1 text-sm text-red-300">MISSED — No check-in recorded on this day.</p>
            ) : selState === 'rest' ? (
              <p className="mt-1 text-sm text-gray-400">Rest day (Sunday) — gym closed.</p>
            ) : (
              <p className="mt-1 text-sm text-gray-400">Upcoming day.</p>
            )}
          </div>
        </Card>

        {/* Weekly bars + recent visits */}
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-4 sm:p-5">
            <h2 className="mb-4 text-base font-semibold text-white">Visits per week</h2>
            <div className="flex h-32 items-end gap-2">
              {stats.weeks.map((w) => (
                <div key={w.label} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-xs font-semibold text-emerald-300">{w.count}</span>
                  <div className="w-full rounded-t-md bg-emerald-500/70" style={{ height: `${Math.max(4, (w.count / maxWeek) * 88)}px` }} />
                  <span className="text-[10px] text-gray-500">{w.label}</span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs text-gray-500">Last 8 weeks (Mon–Sun).</p>
          </Card>

          <Card className="p-4 sm:p-5">
            <h2 className="mb-3 text-base font-semibold text-white">Recent visits</h2>
            {recent.length === 0 ? (
              <Empty title="No visits yet" text="Your check-ins will appear here once you visit the gym." />
            ) : (
              <ul className="divide-y divide-white/5">
                {recent.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <span className="text-gray-200">{formatDate(r.checkInAt, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    <span className="text-gray-400">{fmtTime(r.checkInAt)} – {fmtTime(r.checkOutAt)}</span>
                    <span className="font-semibold text-emerald-300">{fmtDur(r.checkInAt, r.checkOutAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
