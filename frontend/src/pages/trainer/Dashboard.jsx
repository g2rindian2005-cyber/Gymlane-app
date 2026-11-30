// Trainer dashboard — assigned members, recent member activity, quick stats.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Badge, Button, Card, Empty, PageHeader, ProgressRing, Spinner, StatCard, formatDate } from '../../components/ui';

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
  users: 'M17 21v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M9.5 11a4 4 0 100-8 4 4 0 000 8zM22 21v-2a4 4 0 00-3-3.87M15.5 3.13a4 4 0 010 7.75',
  plan: 'M6.5 6.5L17.5 17.5M3 9l3-3 3 3-3 3-3-3zM15 15l3-3 3 3-3 3-3-3zM14 7l3 3M7 14l3 3',
  clock: 'M12 22a10 10 0 100-20 10 10 0 000 20zM12 6v6l4 2',
  activity: 'M23 6l-9.5 9.5-5-5L1 18M17 6h6v6',
};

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
  // Member Progress ring: share of assigned members who are ACTIVE.
  // No per-member progress % endpoint is fetched here, so the ring is
  // labelled exactly as what it measures (active / assigned).
  const activePct = members.length ? Math.round((activeMembers / members.length) * 100) : 0;
  const activePlans = plans.filter((p) => p.isActive !== false).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Trainer Dashboard"
        subtitle="Manage your assigned members"
        actions={(
          <>
            <Link to="/trainer/workouts"><Button>+ Create Plan</Button></Link>
            <Link to="/trainer/diet"><Button variant="secondary">New diet plan</Button></Link>
          </>
        )}
      />
      <p className="text-sm text-gray-400">Welcome back, <span className="font-semibold text-gray-200">{user?.fullName || 'Trainer'}</span> — your members and plans at a glance.</p>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Assigned Members" value={members.length} icon={<SIcon d={IC.users} />} sub={`${activeMembers} active`} />
        <StatCard label="Active Plans" value={activePlans} accent="text-sky-400" icon={<SIcon d={IC.plan} />} sub={`${plans.length} workout plans created`} />
        <StatCard label="Today's Sessions" value="—" accent="text-amber-400" icon={<SIcon d={IC.clock} />} sub="No sessions endpoint — see Sessions page" />
        <StatCard label="Recent Member Logs" value={recentLogs.length} accent="text-teal-300" icon={<SIcon d={IC.activity} />} sub="Across assigned members" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Member Progress ring + photo */}
        <Card className="lg:col-span-1">
          <h2 className="text-base font-bold">Member Progress</h2>
          <div className="mt-4 flex items-center justify-center">
            <ProgressRing value={activePct} size={130} stroke={12} label="Active" />
          </div>
          <p className="mt-3 text-center text-sm text-gray-400">
            <span className="font-semibold text-gray-200">{activeMembers} of {members.length}</span> assigned members are active
          </p>
          <div className="mt-4 overflow-hidden rounded-xl border border-gray-800">
            <img src="/images/trainer.jpg" alt="Trainer working with a member" className="h-40 w-full object-cover" />
          </div>
        </Card>

        {/* Recent Activity */}
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Recent Activity</h2>
            <Link to="/trainer/sessions" className="text-sm font-medium text-neon-soft hover:text-neon-light">Sessions →</Link>
          </div>
          {recentLogs.length === 0 ? <Empty message="No workout logs from your members yet." /> : (
            <ul className="mt-3 divide-y divide-gray-800">
              {recentLogs.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={l.memberName || '?'} />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{l.memberName} — {l.exerciseName}</div>
                      <div className="text-xs text-gray-400">{l.plan?.title || 'Custom'}{l.setsDone != null ? ` · ${l.setsDone} sets` : ''}{l.repsDone != null ? ` × ${l.repsDone} reps` : ''}</div>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs text-gray-400">{formatDate(l.createdAt || l.loggedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* My Members */}
      <Card>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold">My Members</h2>
          <Link to="/trainer/members" className="text-sm font-medium text-neon-soft hover:text-neon-light">View all →</Link>
        </div>
        {members.length === 0 ? <Empty message="No members assigned yet. Ask reception/admin to assign members to you." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-800 text-xs uppercase tracking-wide text-gray-400">
                  <th className="py-2 pr-3 font-medium">Member</th>
                  <th className="py-2 pr-3 font-medium">Membership ID</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Goal</th>
                  <th className="py-2 font-medium">Since</th>
                </tr>
              </thead>
              <tbody>
                {members.slice(0, 6).map((m) => (
                  <tr key={m.id} className="border-b border-gray-800/60 last:border-0 hover:bg-white/[0.03]">
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-3">
                        <Avatar name={m.user?.fullName || '?'} />
                        <span className="font-medium">{m.user?.fullName || '—'}</span>
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-xs text-gray-300">{m.membershipId}</td>
                    <td className="py-2.5 pr-3"><Badge tone={m.status === 'ACTIVE' ? 'green' : m.status === 'EXPIRED' ? 'red' : m.status === 'SUSPENDED' ? 'amber' : 'gray'}>{m.status || '—'}</Badge></td>
                    <td className="py-2.5 pr-3 text-gray-300">{m.fitnessGoal || '—'}</td>
                    <td className="py-2.5 text-gray-300">{formatDate(m.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
