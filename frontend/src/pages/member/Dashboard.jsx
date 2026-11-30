// Member dashboard — FitManager Pro style: greeting banner, Premium Plan card,
// mini-stats, Fitness Progress chart, motivational quote photo, QR membership
// card, BMI, recent workouts and notifications. ALL values from the live API.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Badge, Button, Card, Empty, Spinner, StatCard, formatDate, formatINR } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const daysLeft = (end) => (end ? Math.max(0, Math.ceil((new Date(end) - Date.now()) / 86400000)) : null);
const statusTone = (s) => ({ ACTIVE: 'green', EXPIRED: 'red', CANCELLED: 'red', PENDING: 'amber' }[s] || 'gray');

/* Small outline icons for the stat cards (stroke = currentColor). */
function SIcon({ d }) {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const IC = {
  calendar: 'M8 7V3m8 4V3M3 11h18M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
  workout: 'M6.5 6.5L17.5 17.5M3 9l3-3 3 3-3 3-3-3zM15 15l3-3 3 3-3 3-3-3zM14 7l3 3M7 14l3 3',
  scale: 'M12 3v18M5 7l7-4 7 4M3 13l2-6 2 6a3.5 3.5 0 01-4 0zM17 13l2-6 2 6a3.5 3.5 0 01-4 0z',
  heart: 'M20.8 4.6a5.5 5.5 0 00-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 00-7.8 7.8l1 1L12 21.2l7.8-7.8 1-1a5.5 5.5 0 000-7.8z',
  qr: 'M3 9h4v4H3zM17 3h4v4h-4zM17 17h4v4h-4zM3 17h4v4H3zM7 11h10v2H7z',
};

export default function MemberDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [subs, setSubs] = useState([]);
  const [logs, setLogs] = useState([]);
  const [summary, setSummary] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [progressEntries, setProgressEntries] = useState([]);
  const [qr, setQr] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        // Extra fetches are .catch-guarded so a missing/failed one never
        // breaks the core dashboard (they only feed optional sections).
        const [s, l, p, n, att, prog, qrRes] = await Promise.all([
          api.get('/subscriptions'),
          api.get('/workouts/logs/me'),
          api.get('/progress/summary'),
          api.get('/notifications'),
          api.get('/attendance/me').catch(() => null),
          api.get('/progress/me').catch(() => null),
          api.get('/attendance/my-qr').catch(() => null),
        ]);
        setSubs(list(s.data));
        setLogs(list(l.data));
        setSummary(p.data);
        setNotifications(list(n.data));
        setAttendance(att ? list(att.data) : []);
        setProgressEntries(prog ? list(prog.data) : []);
        setQr(qrRes?.data || null);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const markRead = async (id) => {
    try {
      await api.post(`/notifications/${id}/read`);
      setNotifications((ns) => ns.map((x) => (x.id === id ? { ...x, isRead: true } : x)));
    } catch { /* non-fatal */ }
  };
  const markAllRead = async () => {
    try {
      await api.post('/notifications/read-all');
      setNotifications((ns) => ns.map((x) => ({ ...x, isRead: true })));
    } catch { /* non-fatal */ }
  };

  if (loading) return <Spinner label="Loading your dashboard…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const firstName = (user?.fullName || 'Member').split(' ')[0];
  const current = subs.find((s) => s.status === 'ACTIVE') || subs[0];
  const left = current ? daysLeft(current.endDate) : null;
  const unread = notifications.filter((n) => !n.isRead).length;
  const dateStr = new Date().toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

  // Attendance this month — from /attendance/me check-in dates.
  const now = new Date();
  const attendanceThisMonth = attendance.filter((a) => {
    const d = new Date(a.checkInAt || a.createdAt);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;

  // Weight series — from /progress/me, oldest → newest.
  const sortedProgress = [...progressEntries].sort(
    (a, b) => new Date(a.recordedOn || a.createdAt) - new Date(b.recordedOn || b.createdAt),
  );
  const chartData = sortedProgress.filter((x) => x.weightKg != null).map((x) => ({
    date: new Date(x.recordedOn || x.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    weightKg: Number(x.weightKg),
  }));
  const latest = summary?.latest;
  const membershipId = qr?.membershipId || '—';

  return (
    <div className="space-y-5">
      {/* Greeting banner */}
      <div className="glass relative overflow-hidden">
        <img src="/images/athlete-woman.webp" alt="" className="absolute inset-0 h-full w-full object-cover object-[70%_20%] opacity-50" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-black/20" />
        <div className="relative flex flex-wrap items-start justify-between gap-4 p-6 md:p-7">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
              Hello, <span className="text-neon neon-glow">{firstName}!</span>
            </h1>
            <p className="mt-1.5 text-sm text-gray-300">Stay Fit, Stay Healthy!</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link to="/member/card"><Button>Show my QR card</Button></Link>
              <Link to="/member/workouts"><Button variant="secondary">Log a workout</Button></Link>
            </div>
          </div>
          <span className="rounded-full border border-neon/50 bg-black/50 px-3 py-1.5 text-xs font-semibold text-neon-soft backdrop-blur">{dateStr}</span>
        </div>
      </div>

      {/* Mini-stats — all real */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Attendance this month" value={attendanceThisMonth} icon={<SIcon d={IC.calendar} />} sub={now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })} />
        <StatCard label="Workouts logged" value={logs.length} accent="text-sky-400" icon={<SIcon d={IC.workout} />} sub="All time" />
        <StatCard label="Current weight" value={latest?.weightKg != null ? `${latest.weightKg} kg` : '—'} accent="text-amber-400" icon={<SIcon d={IC.scale} />} sub={latest ? `Logged ${formatDate(latest.recordedOn || latest.createdAt)}` : 'No weight logged yet'} />
        <StatCard label="BMI" value={latest?.bmi ?? '—'} accent="text-fuchsia-300" icon={<SIcon d={IC.heart} />} sub={summary?.bmiCategory || 'Log weight & height to see BMI'} />
      </div>

      {/* Premium Plan + Fitness Progress */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-neon shadow-[0_0_16px_rgba(57,255,20,0.6)]" />
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-widest text-neon-soft">Premium Plan</div>
              <div className="mt-2 text-2xl font-extrabold tracking-tight">{current?.plan?.name || 'No plan yet'}</div>
            </div>
            {current && <Badge tone={statusTone(current.status)}>{current.status}</Badge>}
          </div>
          {current ? (
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex items-center justify-between"><span className="text-gray-400">Valid Till</span><span className="font-semibold">{formatDate(current.endDate)}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Days left</span><span className={`font-semibold ${left !== null && left <= 7 ? 'text-red-400' : 'text-neon-soft'}`}>{left ?? '—'} days</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Price paid</span><span className="font-medium">{formatINR(current.pricePaid ?? current.plan?.price)}</span></div>
              <div className="flex items-center justify-between"><span className="text-gray-400">Started</span><span>{formatDate(current.startDate)}</span></div>
              {left !== null && left <= 7 && (
                <p className="rounded-lg bg-amber-900/40 px-3 py-2 text-xs text-amber-300">Your membership expires in {left} day{left === 1 ? '' : 's'} — renew now to keep training.</p>
              )}
              <div className="pt-2">
                <Link to="/member/payments"><Button className="w-full">Renew Now</Button></Link>
              </div>
            </div>
          ) : (
            <>
              <Empty message="You have no subscription yet. Visit reception to get a plan." />
              <div className="pt-2">
                <Link to="/member/payments"><Button className="w-full">View Plans & Payments</Button></Link>
              </div>
            </>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Fitness Progress</h2>
            <Link to="/member/progress" className="text-sm font-medium text-neon-soft hover:text-neon-light">View progress →</Link>
          </div>
          <p className="mt-0.5 text-xs text-gray-400">
            Weight over time
            {latest?.bmi != null && (
              <> · BMI <b className="text-gray-200">{latest.bmi}</b> ({summary?.bmiCategory || '—'})</>
            )}
            {summary?.weightChangeKg != null && (
              <> · <span className={summary.weightChangeKg > 0 ? 'text-red-400' : 'text-emerald-400'}>{summary.weightChangeKg > 0 ? '+' : ''}{summary.weightChangeKg} kg in {summary.periodDays ?? 30} days</span></>
            )}
          </p>
          {chartData.length === 0 ? (
            <Empty message="No weight entries yet — log your first one on the Progress page." />
          ) : (
            <div className="mt-4 h-60 w-full">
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

      {/* Motivational quote photo + QR membership card */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="glass relative min-h-[220px] overflow-hidden">
          <img src="/images/member-quote.webp" alt="Athlete training" className="absolute inset-0 h-full w-full object-cover object-top" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10" />
          <div className="relative flex h-full flex-col justify-end p-6">
            <div className="text-xs font-semibold uppercase tracking-widest text-neon-soft">Keep pushing</div>
            <p className="mt-2 max-w-md text-2xl font-extrabold leading-tight tracking-tight drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
              “You are stronger than you think!”
            </p>
            <p className="mt-1 text-sm text-gray-300">Every workout brings you closer to your goal.</p>
          </div>
        </div>

        <Card>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">My Membership Card</h2>
              <p className="mt-0.5 text-xs text-gray-400">Show this at reception to check in.</p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neon/15 text-neon-soft ring-1 ring-neon/40"><SIcon d={IC.qr} /></span>
          </div>
          <div className="mt-4 flex items-center gap-4">
            <Avatar name={user?.fullName || 'M'} size="h-12 w-12 text-base" />
            <div className="min-w-0">
              <div className="truncate font-semibold">{user?.fullName || 'Member'}</div>
              <div className="text-xs text-gray-400">{user?.email || ''}</div>
              <div className="mt-1 text-sm">Membership ID <span className="font-mono font-bold text-neon-soft">{membershipId}</span></div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-800 pt-4 text-sm">
            <span className="text-gray-400">Plan: <b className="text-gray-100">{current?.plan?.name || '—'}</b>{current && <> · <Badge tone={statusTone(current.status)}>{current.status}</Badge></>}</span>
            <Link to="/member/card"><Button>View QR Card</Button></Link>
          </div>
        </Card>
      </div>

      {/* Recent workouts + notifications (unchanged logic) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Recent Workout Logs</h2>
            <Link to="/member/workouts" className="text-sm font-medium text-neon-soft hover:text-neon-light">All workouts →</Link>
          </div>
          {logs.length === 0 ? <Empty message="No workouts logged yet." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {logs.slice(0, 5).map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="font-medium">{l.exerciseName} <span className="font-normal text-gray-500">· {l.plan?.title || 'Custom'}</span></span>
                  <span className="shrink-0 text-gray-400">{l.setsDone ?? '—'} sets × {l.repsDone ?? '—'} reps · {formatDate(l.createdAt || l.loggedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Notifications {unread > 0 && <Badge tone="orange">{unread} unread</Badge>}</h2>
            {unread > 0 && <button onClick={markAllRead} className="text-sm font-medium text-neon-soft hover:text-neon-light">Mark all read</button>}
          </div>
          {notifications.length === 0 ? <Empty message="No notifications." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {notifications.slice(0, 6).map((n) => (
                <li key={n.id} className={`flex items-start justify-between gap-3 py-2.5 ${n.isRead ? 'opacity-60' : ''}`}>
                  <div><div className="font-medium">{n.title}</div><div className="text-gray-400">{n.message}</div></div>
                  {!n.isRead && <button onClick={() => markRead(n.id)} className="shrink-0 text-xs font-medium text-neon-soft hover:underline">Mark read</button>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
