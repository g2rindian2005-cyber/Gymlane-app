// Trainer dashboard — assigned members, recent member activity, quick stats.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Card, Empty, Spinner, StatCard, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

export default function TrainerDashboard() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [members, setMembers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [recentLogs, setRecentLogs] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [m, p] = await Promise.all([api.get('/trainers/me/members'), api.get('/workouts')]);
        const ms = list(m.data);
        setMembers(ms);
        const allPlans = list(p.data);
        const myId = user?.trainer?.id;
        setPlans(myId ? allPlans.filter((x) => x.trainerId === myId || x.trainer?.id === myId) : allPlans);
        // Recent activity: latest workout logs across the first few assigned members.
        const logs = (await Promise.all(
          ms.slice(0, 5).map((mem) => api.get(`/workouts/logs/member/${mem.id}`).then((r) => list(r.data).map((l) => ({ ...l, memberName: mem.user?.fullName || mem.membershipId })) ).catch(() => [])),
        )).flat();
        logs.sort((a, b) => new Date(b.createdAt || b.loggedAt) - new Date(a.createdAt || a.loggedAt));
        setRecentLogs(logs.slice(0, 8));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, [user?.trainer?.id]);

  if (loading) return <Spinner label="Loading your dashboard…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const activeMembers = members.filter((m) => m.status === 'ACTIVE').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Welcome, {user?.fullName || 'Trainer'} 💪</h1>
          <p className="mt-1 text-sm text-gray-400">Your members and plans at a glance.</p>
        </div>
        <div className="flex gap-2">
          <Link to="/trainer/workouts" className="rounded-lg bg-neon px-4 py-2 text-sm font-medium text-white hover:bg-neon-soft">New workout plan</Link>
          <Link to="/trainer/diet" className="rounded-lg border border-gray-700 bg-gray-800 px-4 py-2 text-sm font-medium text-gray-100 hover:bg-gray-700">New diet plan</Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned members" value={members.length} sub={`${activeMembers} active`} />
        <StatCard label="My workout plans" value={plans.length} sub="Visible to members" />
        <StatCard label="Recent member logs" value={recentLogs.length} sub="Across assigned members" />
        <StatCard label="Members active today" value="—" sub="No sessions endpoint — see Sessions page" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">My members</h2>
            <Link to="/trainer/members" className="text-sm text-neon-soft hover:underline">View all →</Link>
          </div>
          {members.length === 0 ? <Empty message="No members assigned yet. Ask reception/admin to assign members to you." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {members.slice(0, 6).map((m) => (
                <li key={m.id} className="flex items-center justify-between py-2">
                  <span>{m.user?.fullName || '—'} <span className="text-gray-500">· {m.membershipId}</span></span>
                  <span className="text-gray-400">{m.status || '—'}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Recent member activity</h2>
            <Link to="/trainer/sessions" className="text-sm text-neon-soft hover:underline">Sessions →</Link>
          </div>
          {recentLogs.length === 0 ? <Empty message="No workout logs from your members yet." /> : (
            <ul className="mt-3 divide-y divide-gray-800 text-sm">
              {recentLogs.map((l) => (
                <li key={l.id} className="flex items-center justify-between py-2">
                  <span>{l.memberName} — {l.exerciseName} <span className="text-gray-500">· {l.plan?.title || 'Custom'}</span></span>
                  <span className="text-gray-400">{formatDate(l.createdAt || l.loggedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
