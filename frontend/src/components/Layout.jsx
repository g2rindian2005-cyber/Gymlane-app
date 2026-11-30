// App layout — sidebar navigation (role-based) + topbar + theme toggle.
import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotificationsBell from './NotificationsBell';

const NAV = {
  ADMIN: [
    { to: '/admin', label: 'Dashboard', end: true },
    { to: '/admin/members', label: 'Members' },
    { to: '/admin/trainers', label: 'Trainers' },
    { to: '/admin/plans', label: 'Membership Plans' },
    { to: '/admin/subscriptions', label: 'Subscriptions' },
    { to: '/admin/payments', label: 'Payments' },
    { to: '/admin/invoices', label: 'Invoices' },
    { to: '/admin/expenses', label: 'Expenses' },
    { to: '/admin/attendance', label: 'Attendance' },
    { to: '/admin/reports', label: 'Reports' },
    { to: '/admin/users', label: 'Users' },
  ],
  MEMBER: [
    { to: '/member', label: 'Dashboard', end: true },
    { to: '/member/card', label: 'My Card & QR' },
    { to: '/member/workouts', label: 'Workouts' },
    { to: '/member/diet', label: 'Diet Plans' },
    { to: '/member/progress', label: 'Progress' },
    { to: '/member/payments', label: 'Payments & Invoices' },
    { to: '/member/assistant', label: 'AI Assistant' },
    { to: '/member/profile', label: 'Profile' },
  ],
  TRAINER: [
    { to: '/trainer', label: 'Dashboard', end: true },
    { to: '/trainer/members', label: 'My Members' },
    { to: '/trainer/workouts', label: 'Workout Plans' },
    { to: '/trainer/diet', label: 'Diet Plans' },
    { to: '/trainer/sessions', label: 'Sessions' },
    { to: '/trainer/profile', label: 'Profile' },
  ],
  RECEPTIONIST: [
    { to: '/reception', label: 'Dashboard', end: true },
    { to: '/reception/members', label: 'Members' },
    { to: '/reception/checkin', label: 'QR Check-in' },
    { to: '/reception/attendance', label: 'Attendance' },
    { to: '/reception/renewals', label: 'Renewals' },
    { to: '/reception/payments', label: 'Payments' },
  ],
};

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [light, setLight] = useState(false);
  const [open, setOpen] = useState(false);

  const nav = NAV[user?.role] || [];
  const home = user?.role === 'ADMIN' ? '/admin' : user?.role === 'MEMBER' ? '/member' : user?.role === 'TRAINER' ? '/trainer' : '/reception';

  function toggleTheme() {
    const next = !light;
    setLight(next);
    document.documentElement.classList.toggle('light', next);
  }

  function handleLogout() {
    logout();
    navigate('/login');
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0a] text-gray-100">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 transform border-r border-white/10 bg-[#101010] transition-transform md:static md:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-2 px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-neon text-lg text-black font-black">G</span>
          <div>
            <div className="text-lg font-bold leading-none">Gymlane</div>
            <div className="text-[11px] text-gray-400">Smart Gym Management</div>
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
                `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-neon/15 text-neon-soft' : 'text-gray-300 hover:bg-gray-800'}`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="absolute inset-x-0 bottom-0 border-t border-gray-800 p-4">
          <div className="text-sm font-medium">{user?.fullName}</div>
          <div className="text-xs text-gray-400">{user?.email} · {user?.role}</div>
          <button onClick={handleLogout} className="mt-3 w-full rounded-lg bg-gray-800 px-3 py-2 text-sm hover:bg-gray-700">
            Log out
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-white/10 bg-[#101010]/80 px-4 py-3 backdrop-blur-xl">
          <button className="rounded-lg bg-gray-800 px-3 py-2 text-sm md:hidden" onClick={() => setOpen(!open)}>
            Menu
          </button>
          <button onClick={() => navigate(home)} className="hidden text-sm font-medium text-gray-300 hover:text-white md:block">
            Gymlane
          </button>
          <div className="flex items-center gap-2">
            <NotificationsBell />
            <button onClick={toggleTheme} className="rounded-lg bg-gray-800 px-3 py-2 text-sm hover:bg-gray-700">
              {light ? 'Dark' : 'Light'} theme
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
