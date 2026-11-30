// Trainer members — assigned members table; click to view profile, progress, attendance.
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/client';
import { Avatar, Badge, Card, Empty, PageHeader, Spinner, Table, formatDate, inputCls } from '../../components/ui';

const list = (d) => (Array.isArray(d) ? d : d?.items || []);
const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';
const tone = (s) => ({ ACTIVE: 'green', EXPIRED: 'red', SUSPENDED: 'amber', INACTIVE: 'gray' }[s] || 'gray');

export default function TrainerMembers() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [members, setMembers] = useState([]);
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') || '');
  // Layout search pill navigates here with ?q= — honour it.
  useEffect(() => { const q = searchParams.get('q'); if (q != null) setSearch(q); }, [searchParams]);
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/trainers/me/members');
        setMembers(list(data));
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const openMember = async (m) => {
    setSelected(m);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const [progress, logs] = await Promise.all([
        api.get(`/progress/member/${m.id}`).catch(() => ({ data: [] })),
        api.get(`/workouts/logs/member/${m.id}`).catch(() => ({ data: [] })),
      ]);
      setDetail({ progress: list(progress.data), logs: list(logs.data) });
    } catch (e) {
      setDetailError(errMsg(e));
    } finally {
      setDetailLoading(false);
    }
  };

  if (loading) return <Spinner label="Loading your members…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const filtered = members.filter((m) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (m.user?.fullName || '').toLowerCase().includes(q) || (m.membershipId || '').toLowerCase().includes(q) || (m.user?.email || '').toLowerCase().includes(q) || (m.user?.phone || '').toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      <PageHeader title={`My Members (${members.length})`} subtitle="Members assigned to you by admin / reception. Attendance records are only visible to admin and reception — progress and workout logs are shown here." />

      <Card>
        <input className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, membership ID, email or phone…" />
        {filtered.length === 0 ? <Empty message={members.length === 0 ? 'No members assigned yet.' : 'No members match your search.'} /> : (
          <Table headers={['Member', 'Membership ID', 'Status', 'Goal', 'Since']}>
            {filtered.map((m) => (
              <tr key={m.id} onClick={() => openMember(m)} className={`cursor-pointer border-b border-gray-800/60 hover:bg-white/[0.03] ${selected?.id === m.id ? 'bg-gray-800/60' : ''}`}>
                <td className="py-2.5 pr-3"><div className="flex items-center gap-3"><Avatar name={m.user?.fullName || '?'} /><div><div className="font-medium">{m.user?.fullName || '—'}</div><div className="text-xs text-gray-500">{m.user?.email || ''}</div></div></div></td>
                <td className="py-2.5 pr-3 font-mono text-xs">{m.membershipId}</td>
                <td className="py-2.5 pr-3"><Badge tone={tone(m.status)}>{m.status || '—'}</Badge></td>
                <td className="py-2.5 pr-3 text-gray-400">{m.fitnessGoal || '—'}</td>
                <td className="py-2.5">{formatDate(m.createdAt)}</td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      {selected && (
        <Card>
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-lg font-semibold">{selected.user?.fullName}</h2>
              <p className="text-sm text-gray-400">{selected.membershipId} · {selected.user?.email} · {selected.user?.phone || 'No phone'} · {selected.gender || ''} · DOB {selected.dateOfBirth ? formatDate(selected.dateOfBirth) : '—'}</p>
              <p className="mt-1 text-sm text-gray-400">Goal: {selected.fitnessGoal || '—'} · Height {selected.heightCm ?? '—'} cm · Weight {selected.weightKg ?? '—'} kg</p>
            </div>
            <button onClick={() => { setSelected(null); setDetail(null); }} className="text-sm text-gray-400 hover:text-white">Close</button>
          </div>
          {detailLoading ? <Spinner label="Loading member detail…" /> : detailError ? <p className="mt-3 text-sm text-red-400">{detailError}</p> : detail && (
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <h3 className="font-semibold">Progress entries ({detail.progress.length})</h3>
                {detail.progress.length === 0 ? <Empty message="No progress entries." /> : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {detail.progress.slice(0, 5).map((x) => (
                      <li key={x.id} className="flex justify-between border-b border-gray-800/60 py-1">
                        <span>{formatDate(x.recordedOn || x.createdAt)}</span>
                        <span>{x.weightKg != null ? `${x.weightKg} kg` : '—'}{x.bmi != null ? ` · BMI ${x.bmi}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h3 className="font-semibold">Recent workout logs ({detail.logs.length})</h3>
                {detail.logs.length === 0 ? <Empty message="No workout logs." /> : (
                  <ul className="mt-2 space-y-1 text-sm">
                    {detail.logs.slice(0, 5).map((l) => (
                      <li key={l.id} className="flex justify-between border-b border-gray-800/60 py-1">
                        <span>{l.exerciseName} <span className="text-gray-500">· {l.plan?.title || 'Custom'}</span></span>
                        <span className="text-gray-400">{formatDate(l.createdAt || l.loggedAt)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
