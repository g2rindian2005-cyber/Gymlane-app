// Trainer profile — view only.
//
// API note: the backend exposes GET /trainers/me/profile but NO
// PUT /trainers/me/profile, and PUT /trainers/:id is ADMIN-only, so a trainer
// cannot edit their own profile through the API. This page shows the profile
// and tells the trainer to ask an admin for changes, instead of showing a
// form that would always fail with 403.
import { useEffect, useState } from 'react';
import api from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Avatar, Badge, Card, PageHeader, Spinner, formatINR } from '../../components/ui';

const errMsg = (e) => e?.response?.data?.error || e?.message || 'Something went wrong';

function parseCerts(c) {
  if (!c) return [];
  if (Array.isArray(c)) return c;
  try {
    const parsed = JSON.parse(c);
    return Array.isArray(parsed) ? parsed : [c];
  } catch {
    return [c];
  }
}

export default function TrainerProfile() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get('/trainers/me/profile');
        setProfile(data);
      } catch (e) {
        setError(errMsg(e));
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <Spinner label="Loading profile…" />;
  if (error) return <Card><p className="text-sm text-red-400">{error}</p></Card>;

  const certs = parseCerts(profile?.certifications);
  const rows = [
    ['Name', profile?.user?.fullName || user?.fullName || '—'],
    ['Email', profile?.user?.email || user?.email || '—'],
    ['Phone', profile?.user?.phone || '—'],
    ['Specialization', profile?.specialization || '—'],
    ['Experience', profile?.experienceYears != null ? `${profile.experienceYears} years` : '—'],
    ['Hourly rate', profile?.hourlyRate != null ? `${formatINR(profile.hourlyRate)} / hour` : '—'],
    ['Available', profile?.isAvailable === false ? 'No' : 'Yes'],
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="My Profile" subtitle="Your trainer profile — specialization, experience and certifications." />
      <Card>
        <div className="mb-5 flex items-center gap-4">
          <Avatar name={profile?.user?.fullName || user?.fullName || '?'} size="h-16 w-16 text-xl" />
          <div>
            <div className="text-lg font-bold">{profile?.user?.fullName || user?.fullName || '—'}</div>
            <div className="text-sm text-gray-400">{profile?.user?.email || user?.email || '—'}</div>
            <div className="mt-1"><Badge tone={profile?.isAvailable === false ? 'gray' : 'green'}>{profile?.isAvailable === false ? 'Not available' : 'Available'}</Badge></div>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <div className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</div>
              <div className="mt-1 text-sm font-medium">{value}</div>
            </div>
          ))}
        </div>
        <div className="mt-6">
          <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Bio</div>
          <p className="mt-1 text-sm text-gray-300">{profile?.bio || 'No bio added yet.'}</p>
        </div>
        <div className="mt-6">
          <div className="text-xs font-medium uppercase tracking-wide text-gray-400">Certifications</div>
          {certs.length === 0 ? (
            <p className="mt-1 text-sm text-gray-400">No certifications listed.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {certs.map((c, i) => (
                <li key={i} className="rounded-full bg-neon/15 px-3 py-1 text-xs font-medium text-neon-light">{c}</li>
              ))}
            </ul>
          )}
        </div>
      </Card>
      <Card>
        <p className="text-sm text-gray-400">
          Profile editing is not available in the trainer panel: the backend has no trainer self-edit endpoint
          (updating a trainer profile is admin-only). To change your specialization, experience, certifications,
          bio or hourly rate, please ask an admin to update it.
        </p>
      </Card>
    </div>
  );
}
