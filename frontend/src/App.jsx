// Gymlane frontend — React Router with role-based panels.
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
// Admin pages
import AdminDashboard from './pages/admin/Dashboard';
import AdminMembers from './pages/admin/Members';
import AdminTrainers from './pages/admin/Trainers';
import AdminPlans from './pages/admin/Plans';
import AdminSubscriptions from './pages/admin/Subscriptions';
import AdminPayments from './pages/admin/Payments';
import AdminInvoices from './pages/admin/Invoices';
import AdminExpenses from './pages/admin/Expenses';
import AdminAttendance from './pages/admin/Attendance';
import AdminReports from './pages/admin/Reports';
import AdminUsers from './pages/admin/Users';
// Member pages
import MemberDashboard from './pages/member/Dashboard';
import MemberAttendance from './pages/member/Attendance';
import MemberCard from './pages/member/Card';
import MemberWorkouts from './pages/member/Workouts';
import MemberDiet from './pages/member/Diet';
import MemberProgress from './pages/member/Progress';
import MemberPayments from './pages/member/Payments';
import MemberAssistant from './pages/member/Assistant';
import MemberProfile from './pages/member/Profile';
// Trainer pages
import TrainerDashboard from './pages/trainer/Dashboard';
import TrainerMembers from './pages/trainer/Members';
import TrainerWorkouts from './pages/trainer/Workouts';
import TrainerDiet from './pages/trainer/Diet';
import TrainerSessions from './pages/trainer/Sessions';
import TrainerProfile from './pages/trainer/Profile';
// Receptionist pages
import ReceptionDashboard from './pages/reception/Dashboard';
import ReceptionMembers from './pages/reception/Members';
import ReceptionCheckin from './pages/reception/Checkin';
import ReceptionAttendance from './pages/reception/Attendance';
import ReceptionRenewals from './pages/reception/Renewals';
import ReceptionPayments from './pages/reception/Payments';

function RequireAuth({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="flex min-h-screen items-center justify-center bg-gray-950 text-gray-300">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

function HomeRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  const home = { ADMIN: '/admin', MEMBER: '/member', TRAINER: '/trainer', RECEPTIONIST: '/reception' }[user.role] || '/member';
  return <Navigate to={home} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route element={<RequireAuth><Layout /></RequireAuth>}>
            <Route path="/" element={<HomeRedirect />} />
            {/* Admin */}
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/admin/members" element={<AdminMembers />} />
            <Route path="/admin/trainers" element={<AdminTrainers />} />
            <Route path="/admin/plans" element={<AdminPlans />} />
            <Route path="/admin/subscriptions" element={<AdminSubscriptions />} />
            <Route path="/admin/payments" element={<AdminPayments />} />
            <Route path="/admin/invoices" element={<AdminInvoices />} />
            <Route path="/admin/expenses" element={<AdminExpenses />} />
            <Route path="/admin/attendance" element={<AdminAttendance />} />
            <Route path="/admin/reports" element={<AdminReports />} />
            <Route path="/admin/users" element={<AdminUsers />} />
            {/* Member */}
            <Route path="/member" element={<MemberDashboard />} />
            <Route path="/member/attendance" element={<MemberAttendance />} />
            <Route path="/member/card" element={<MemberCard />} />
            <Route path="/member/workouts" element={<MemberWorkouts />} />
            <Route path="/member/diet" element={<MemberDiet />} />
            <Route path="/member/progress" element={<MemberProgress />} />
            <Route path="/member/payments" element={<MemberPayments />} />
            <Route path="/member/assistant" element={<MemberAssistant />} />
            <Route path="/member/profile" element={<MemberProfile />} />
            {/* Trainer */}
            <Route path="/trainer" element={<TrainerDashboard />} />
            <Route path="/trainer/members" element={<TrainerMembers />} />
            <Route path="/trainer/workouts" element={<TrainerWorkouts />} />
            <Route path="/trainer/diet" element={<TrainerDiet />} />
            <Route path="/trainer/sessions" element={<TrainerSessions />} />
            <Route path="/trainer/profile" element={<TrainerProfile />} />
            {/* Receptionist */}
            <Route path="/reception" element={<ReceptionDashboard />} />
            <Route path="/reception/members" element={<ReceptionMembers />} />
            <Route path="/reception/checkin" element={<ReceptionCheckin />} />
            <Route path="/reception/attendance" element={<ReceptionAttendance />} />
            <Route path="/reception/renewals" element={<ReceptionRenewals />} />
            <Route path="/reception/payments" element={<ReceptionPayments />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
