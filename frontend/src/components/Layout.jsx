// App layout — FitManager Pro style: icon sidebar (role-based) + topbar with
// search pill, notification bell, theme toggle and user avatar. Sidebar is KEPT
// (user: "pahele jaisa rahendo") — only restyled, never moved to the top.
import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import NotificationsBell from './NotificationsBell';
import { Avatar } from './ui';

/* Minimal outline icons (24x24, stroke). */
function Icon({ d, className = 'h-5 w-5' }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  dashboard: 'M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10',
  members: 'M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.87M15.5 3.13a4 4 0 010 7.75',
  trainers: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  plans: 'M2 8a2 2 0 012-2h16a2 2 0 012 2v8a2 2 0 01-2 2H4a2 2 0 01-2-2V8zM2 10h20M6 15h4',
  subscriptions: 'M8 7V3m8 4V3M3 11h18M5 5h14a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
  payments: 'M12 2v20M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  invoices: 'M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8l-6-6zM14 2v6h6M9 13h6M9 17h6',
  expenses: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  attendance: 'M3 9h4v4H3zM17 3h4v4h-4zM17 17h4v4h-4zM3 17h4v4H3zM7 11h6v2H7zM13 15h4v2h-4z',
  reports: 'M18 20V10M12 20V4M6 20v-6',
  users: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
  card: 'M3 9h4v4H3zM17 3h4v4h-4zM17 17h4v4h-4zM3 17h4v4H3zM7 11h10v2H7z',
  workouts: 'M6.5 6.5L17.5 17.5M3 9l3-3 3 3-3 3-3-3zM15 15l3-3 3 3-3 3-3-3zM14 7l3 3M7 14l3 3',
  diet: 'M11 20A7 7 0 019.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10zM2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12',
  progress: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
  assistant: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15z',
  profile: 'M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z',
  sessions: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  checkin: 'M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M7 12h10',
  renewals: 'M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0114.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0020.5 15',
};

const NAV = {
  ADMIN: [
    { to: '/admin', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/admin/members', label: 'Members', icon: 'members' },
    { to: '/admin/trainers', label: 'Trainers', icon: 'trainers' },
    { to: '/admin/plans', label: 'Membership Plans', icon: 'plans' },
    { to: '/admin/subscriptions', label: 'Subscriptions', icon: 'subscriptions' },
    { to: '/admin/payments', label: 'Payments', icon: 'payments' },
    { to: '/admin/invoices', label: 'Invoices', icon: 'invoices' },
    { to: '/admin/expenses', label: 'Expenses', icon: 'expenses' },
    { to: '/admin/attendance', label: 'Attendance', icon: 'attendance' },
    { to: '/admin/reports', label: 'Reports', icon: 'reports' },
    { to: '/admin/users', label: 'Users', icon: 'users' },
  ],
  MEMBER: [
    { to: '/member', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/member/attendance', label: 'My Attendance', icon: 'attendance' },
    { to: '/member/card', label: 'My Card & QR', icon: 'card' },
    { to: '/member/workouts', label: 'Workouts', icon: 'workouts' },
    { to: '/member/diet', label: 'Diet Plans', icon: 'diet' },
    { to: '/member/progress', label: 'Progress', icon: 'progress' },
    { to: '/member/payments', label: 'Payments & Invoices', icon: 'invoices' },
    { to: '/member/assistant', label: 'AI Assistant', icon: 'assistant' },
    { to: '/member/profile', label: 'Profile', icon: 'profile' },
  ],
  TRAINER: [
    { to: '/trainer', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/trainer/members', label: 'My Members', icon: 'members' },
    { to: '/trainer/workouts', label: 'Workout Plans', icon: 'workouts' },
    { to: '/trainer/diet', label: 'Diet Plans', icon: 'diet' },
    { to: '/trainer/sessions', label: 'Sessions', icon: 'sessions' },
    { to: '/trainer/profile', label: 'Profile', icon: 'profile' },
  ],
  RECEPTIONIST: [
    { to: '/reception', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/reception/members', label: 'Members', icon: 'members' },
    { to: '/reception/checkin', label: 'QR Check-in', icon: 'checkin' },
    { to: '/reception/attendance', label: 'Attendance', icon: 'attendance' },
    { to: '/reception/renewals', label: 'Renewals', icon: 'renewals' },
    { to: '/reception/payments', label: 'Payments', icon: 'payments' },
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [light, setLight] = useState(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const nav = NAV[user?.role] || [];
  const home = user?.role === 'ADMIN' ? '/admin' : user?.role === 'MEMBER' ? '/member' : user?.role === 'TRAINER' ? '/trainer' : '/reception';
  const membersPage = user?.role === 'ADMIN' ? '/admin/members' : user?.role === 'RECEPTIONIST' ? '/reception/members' : user?.role === 'TRAINER' ? '/trainer/members' : '/member';
  const [side, setSide] = useState(null);

  /* Sidebar spotlight card — fills the gap under the nav links with real
     role-specific info (member plan, today's check-ins). Failures are silent:
     the card simply falls back to a motivational tile. */
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (user?.role === 'MEMBER') {
          const res = await api.get('/subscriptions');
          const list = Array.isArray(res.data) ? res.data : res.data?.items || res.data?.subscriptions || [];
          const active = list.find((s) => s.status === 'ACTIVE') || list[0];
          if (alive && active) {
            setSide({
              kind: 'plan',
              plan: active.plan?.name || active.planName || 'Membership',
              till: active.endDate || active.end_date || '',
            });
          }
        } else if (user?.role === 'ADMIN' || user?.role === 'RECEPTIONIST') {
          const [todayRes, membersRes] = await Promise.all([
            api.get('/attendance/today', { params: { limit: 100 } }).catch(() => null),
            api.get('/members', { params: { limit: 1 } }).catch(() => null),
          ]);
          if (!alive) return;
          const todayList = todayRes ? (Array.isArray(todayRes.data) ? todayRes.data : todayRes.data?.items || []) : [];
          setSide({
            kind: 'today',
            checkins: todayList.length,
            members: membersRes?.data?.total || 0,
          });
        }
      } catch {
        /* leave the fallback tile */
      }
    })();
    return () => { alive = false; };
  }, [user?.role]);

  function toggleTheme() {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle('light', next);
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  function onSearch(e) {
    e.preventDefault();
    const q = query.trim();
    navigate(membersPage + (q ? `?q=${encodeURIComponent(q)}` : ''));
    setOpen(false);
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0a] text-gray-100">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-white/10 bg-[#0d0d0d] transition-transform md:static md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 pb-3 pt-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neon text-xl font-black text-black shadow-[0_0_20px_rgba(57,255,20,0.4)]">G</span>
          <div>
            <div className="text-lg font-extrabold leading-none tracking-tight">Gymlane</div>
            <div className="mt-0.5 text-[11px] text-gray-400">Stronger. Healthier. Happier.</div>
          </div>
        </div>
        <nav className="space-y-1 px-3 py-2">
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'bg-neon font-bold text-black shadow-[0_0_18px_rgba(57,255,20,0.35)]'
                    : 'text-gray-300 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              <Icon d={ICONS[item.icon] || ICONS.dashboard} className="h-5 w-5 shrink-0" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        {/* Sidebar spotlight — fills the gap under the nav links. */}
        <div className="flex-1 overflow-hidden px-3 pb-2 pt-1">
          <div className="relative flex h-full min-h-[140px] flex-col overflow-hidden rounded-2xl border border-white/10">
            <img src="/images/member-quote.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-60" />
            <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-transparent" />
            <div className="relative mt-auto p-4">
              {user?.role === 'MEMBER' && side?.kind === 'plan' ? (
                <>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-neon-soft">My Membership</div>
                  <div className="mt-1 text-base font-bold leading-tight">{side.plan}</div>
                  {side.till && <div className="mt-0.5 text-xs text-gray-300">Valid till {new Date(side.till).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>}
                  <button onClick={() => { setOpen(false); navigate('/member/payments'); }} className="mt-3 rounded-lg bg-neon px-3 py-2 text-xs font-bold text-black hover:brightness-110">Renew Now</button>
                </>
              ) : (user?.role === 'ADMIN' || user?.role === 'RECEPTIONIST') && side?.kind === 'today' ? (
                <>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-neon-soft">Today at a glance</div>
                  <div className="mt-1 text-base font-bold leading-tight">{side.checkins} check-ins today</div>
                  <div className="mt-0.5 text-xs text-gray-300">{side.members} total members</div>
                  <button onClick={() => { setOpen(false); navigate(user?.role === 'ADMIN' ? '/admin/attendance' : '/reception/attendance'); }} className="mt-3 rounded-lg bg-neon px-3 py-2 text-xs font-bold text-black hover:brightness-110">View Attendance</button>
                </>
              ) : user?.role === 'TRAINER' ? (
                <>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-neon-soft">Train strong</div>
                  <div className="mt-1 text-base font-bold leading-tight">You are stronger than you think!</div>
                  <button onClick={() => { setOpen(false); navigate('/trainer/workouts'); }} className="mt-3 rounded-lg bg-neon px-3 py-2 text-xs font-bold text-black hover:brightness-110">Create Plan</button>
                </>
              ) : (
                <>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-neon-soft">Stronger. Healthier. Happier.</div>
                  <div className="mt-1 text-base font-bold leading-tight">No excuses. Just results.</div>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={user?.fullName || user?.email} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold">{user?.fullName}</div>
              <div className="truncate text-xs text-gray-400">{user?.email} · {user?.role}</div>
            </div>
          </div>
          <button onClick={handleLogout} className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-300 transition hover:bg-white/5 hover:text-white">
            <Icon d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" className="h-5 w-5 shrink-0" />
            Log out
          </button>
          <p className="mt-4 text-center text-[11px] text-gray-500">
            Created by <span className="font-semibold text-neon-soft">Gokul Rathod</span>
          </p>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-white/10 bg-[#0a0a0a]/90 px-4 py-3 backdrop-blur-xl">
          <button className="rounded-lg bg-gray-800 px-3 py-2 text-sm md:hidden" onClick={() => setOpen(!open)} aria-label="Open menu">
            ☰
          </button>
          <form onSubmit={onSearch} className="hidden min-w-0 flex-1 items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 sm:flex sm:max-w-md">
            <span className="text-gray-400">⌕</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search members, trainers, or anything…"
              className="w-full bg-transparent text-sm text-gray-100 placeholder-gray-500 focus:outline-none"
            />
          </form>
          <div className="ml-auto flex items-center gap-2">
            <NotificationsBell />
            <button onClick={toggleTheme} className="rounded-lg bg-gray-800 px-3 py-2 text-sm font-medium hover:bg-gray-700" aria-label="Toggle theme">
              {light ? '☀ Dark' : '◐ Light'}
            </button>
            <button onClick={() => navigate(home)} className="flex items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/5" title="My dashboard">
              <Avatar name={user?.fullName || user?.email} />
              <span className="hidden text-left leading-tight lg:block">
                <span className="block text-sm font-semibold">{user?.fullName}</span>
                <span className="block text-[11px] capitalize text-gray-400">{(user?.role || '').toLowerCase()}</span>
              </span>
            </button>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
