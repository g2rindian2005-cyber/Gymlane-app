// Trainer sessions — there is no dedicated sessions endpoint, so this shows
// assigned members and their recent workout logs, honestly labelled as activity.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { Card, Empty, Spinner, formatDate } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

export default function TrainerSessions() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [rows, setRows] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/trainers/me/members');
        const members = list(data);
        const perMember = await Promise.all(
          members.map(async (m) => {
            const logs = await api.get(`/workouts/logs/member/${m.id}`).then((r) => list(r.data)).catch(() => []);
            const progress = await api.get(`/progress/member/${m.id}`).then((r) => list(r.data)).catch(() => []);
            return { member: m, logs, progress };
          }),
        );
        setRows(perMember);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading sessions…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const allLogs = rows.flatMap((r) => r.logs.map((l) => ({ ...l, memberName: r.member.user?.fullName || r.member.membershipId })));
  allLogs.sort((a, b) => new Date(b.createdAt || b.loggedAt) - new Date(a.createdAt || a.loggedAt));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Sessions</h1>
      <Card>
        <p className="text-sm text-gray-400">
          Note: the backend has no dedicated training-sessions endpoint, so there is no bookable session schedule yet.
          This page shows <strong className="text-gray-200">recent member activity</strong> — the latest workout logs from your assigned members — as the session log.
        </p>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Recent member activity</h2>
        {allLogs.length === 0 ? <Empty message="No workout logs from your members yet." /> : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-gray-800 text-left text-gray-400"><th className="py-2">Date</th><th>Member</th><th>Exercise</th><th>Plan</th><th>Sets</th><th>Reps</th><th>Duration</th></tr></thead>
              <tbody>
                {allLogs.slice(0, 30).map((l) => (
                  <tr key={l.id} className="border-b border-gray-800/60">
                    <td className="py-2">{formatDate(l.createdAt || l.loggedAt)}</td>
                    <td className="font-medium">{l.memberName}</td>
                    <td>{l.exerciseName}</td>
                    <td>{l.plan?.title || '—'}</td>
                    <td>{l.setsDone ?? '—'}</td>
                    <td>{l.repsDone ?? '—'}</td>
                    <td>{l.durationSec != null ? `${l.durationSec}s` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Members & last activity</h2>
        {rows.length === 0 ? <Empty message="No members assigned yet." /> : (
          <ul className="mt-3 divide-y divide-gray-800 text-sm">
            {rows.map(({ member, logs, progress }) => {
              const last = logs[0];
              const lastP = progress[progress.length - 1];
              return (
                <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="font-medium">{member.user?.fullName || '—'} <span className="text-gray-500">· {member.membershipId}</span></span>
                  <span className="text-gray-400">
                    {last ? `Last workout: ${last.exerciseName} on ${formatDate(last.createdAt || last.loggedAt)}` : 'No workouts logged'}
                    {lastP?.weightKg != null ? ` · Latest weight ${lastP.weightKg} kg` : ''}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
