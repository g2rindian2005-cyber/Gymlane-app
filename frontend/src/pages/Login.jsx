// Login page (also hosts member self-registration).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Field, inputCls } from '../components/ui';

const HOME = { ADMIN: '/admin', MEMBER: '/member', TRAINER: '/trainer', RECEPTIONIST: '/reception' };

export default function Login() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', fullName: '', phone: '' });

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const user = await login(form.email, form.password);
        navigate(HOME[user.role] || '/member');
      } else {
        const data = await register(form);
        navigate(HOME[data.user.role] || '/member');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a] px-4 text-gray-100">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/[0.04] p-8 backdrop-blur-xl">
        <div className="mb-6 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-neon text-2xl text-black font-black">G</span>
          <h1 className="mt-3 text-2xl font-bold">Gymlane</h1>
          <p className="text-sm text-gray-400">Smart Gym Management & Automation</p>
        </div>

        <div className="mb-5 flex rounded-lg bg-gray-800 p-1">
          <button onClick={() => setMode('login')} className={`flex-1 rounded-md py-2 text-sm font-medium ${mode === 'login' ? 'bg-neon text-black' : 'text-gray-300'}`}>
            Sign in
          </button>
          <button onClick={() => setMode('register')} className={`flex-1 rounded-md py-2 text-sm font-medium ${mode === 'register' ? 'bg-neon text-black' : 'text-gray-300'}`}>
            Join as member
          </button>
        </div>

        {error && <div className="mb-4 rounded-lg bg-red-900/50 px-3 py-2 text-sm text-red-200">{error}</div>}

        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && (
            <>
              <Field label="Full name">
                <input className={inputCls} value={form.fullName} onChange={(e) => set('fullName', e.target.value)} required placeholder="Your name" />
              </Field>
              <Field label="Phone">
                <input className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="9876543210" />
              </Field>
            </>
          )}
          <Field label="Email">
            <input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} required placeholder="you@example.com" />
          </Field>
          <Field label="Password">
            <input type="password" className={inputCls} value={form.password} onChange={(e) => set('password', e.target.value)} required placeholder="••••••••" />
          </Field>
          <Button type="submit" disabled={busy} className="w-full py-2.5">
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create my membership'}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-gray-500">
          Demo — Admin: admin@gymlane.local / Admin@123 · Member: member@gymlane.local / Member@123
        </p>
      </div>
    </div>
  );
}
