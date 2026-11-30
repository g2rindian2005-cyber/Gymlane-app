// Login page — FitManager Pro split layout: photo panel (woman training,
// Gymlane brand, "Stronger Healthier Happier") + form panel (Login/Register
// tabs, Welcome Back, email/password, Remember Me, Sign In, Google/Apple).
// Auth runs through AWS Cognito (frontend/src/api/cognito.js): sign-up
// emails a 6-digit verification code (OTP), sign-in handles the
// not-confirmed and new-password-required cases, and forgot-password is
// Cognito's code flow. No custom JWT login anymore.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button, Field, inputCls } from '../components/ui';

const HOME = { ADMIN: '/admin', MEMBER: '/member', TRAINER: '/trainer', RECEPTIONIST: '/reception' };

function friendlyError(err) {
  const code = err?.code || '';
  const message = err?.message || '';
  switch (code) {
    case 'UserNotConfirmedException':
      return 'Your email is not verified yet — enter the code we sent you.';
    case 'NotAuthorizedException':
      return 'Incorrect email or password.';
    case 'UserNotFoundException':
      return 'No account found for this email.';
    case 'UsernameExistsException':
      return 'An account with this email already exists — try signing in.';
    case 'CodeMismatchException':
      return 'That code is incorrect — check the email and try again.';
    case 'ExpiredCodeException':
      return 'That code has expired — tap "Resend code" for a new one.';
    case 'InvalidPasswordException':
      return 'Password must be at least 8 characters and include a lowercase letter and a number.';
    case 'InvalidParameterException':
      return message || 'Please check the details you entered.';
    case 'LimitExceededException':
      return 'Too many attempts — please wait a while and try again.';
    default:
      return message || 'Something went wrong';
  }
}

export default function Login() {
  const { login, signUpUser, confirmSignUp, resendCode, forgotPassword, confirmForgotPassword } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState('login');
  // step: 'form' | 'otp' | 'newPassword' | 'forgot' | 'forgotConfirm'
  const [step, setStep] = useState('form');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [remember, setRemember] = useState(true);
  const [form, setForm] = useState({ email: '', password: '', fullName: '', phone: '' });
  const [otp, setOtp] = useState('');
  const [newPw, setNewPw] = useState('');
  const [newPwConfirm, setNewPwConfirm] = useState('');
  const [completeNewPassword, setCompleteNewPassword] = useState(null);
  const [resendIn, setResendIn] = useState(0);

  function set(k, v) {
    setForm((f) => ({ ...f, [k]: v }));
  }

  function goHome(user) {
    navigate(HOME[user.role] || '/member');
  }

  function startResendCooldown() {
    setResendIn(60);
    const t = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1) {
          clearInterval(t);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'login') {
        const result = await login(form.email, form.password);
        if (result.challenge === 'NEW_PASSWORD_REQUIRED') {
          setCompleteNewPassword(() => result.completeNewPassword);
          setInfo('This account was migrated — please set a permanent password to continue.');
          setStep('newPassword');
          return;
        }
        goHome(result.user);
      } else {
        await signUpUser(form);
        setInfo(`We sent a 6-digit verification code to ${form.email}. Enter it below to activate your membership.`);
        setStep('otp');
        startResendCooldown();
      }
    } catch (err) {
      if (err?.code === 'UserNotConfirmedException') {
        setInfo(`Your email is not verified yet — enter the 6-digit code sent to ${form.email}.`);
        setStep('otp');
        startResendCooldown();
        return;
      }
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitOtp(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      const result = await confirmSignUp(form.email, otp, form.password);
      if (result.challenge === 'NEW_PASSWORD_REQUIRED') {
        setCompleteNewPassword(() => result.completeNewPassword);
        setInfo('Please set a permanent password to continue.');
        setStep('newPassword');
        return;
      }
      goHome(result.user);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitNewPassword(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (newPw.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPw !== newPwConfirm) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const user = await completeNewPassword(newPw);
      goHome(user);
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function doResend() {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await resendCode(form.email);
      setInfo(`A new code was sent to ${form.email}.`);
      startResendCooldown();
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitForgot(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await forgotPassword(form.email);
      setInfo(`We sent a reset code to ${form.email}. Enter it below with your new password.`);
      setStep('forgotConfirm');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function submitForgotConfirm(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    if (newPw.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPw !== newPwConfirm) {
      setError('The new passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await confirmForgotPassword(form.email, otp, newPw);
      setInfo('Password reset — sign in with your new password.');
      setStep('form');
      setMode('login');
      setOtp('');
      setNewPw('');
      setNewPwConfirm('');
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  function social(provider) {
    setError('');
    setInfo(`${provider} sign-in is not set up yet — please sign in with your email.`);
  }

  function backToForm() {
    setStep('form');
    setError('');
    setInfo('');
    setOtp('');
  }

  return (
    <div className="flex min-h-screen bg-[#0a0a0a] text-gray-100">
      {/* Left — photo panel */}
      <div className="relative hidden w-[46%] overflow-hidden lg:block">
        <img src="/images/login-woman.jpg" alt="Woman training with a dumbbell" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/40" />
        <div className="absolute inset-x-0 top-0 flex flex-col items-center px-8 pt-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-neon text-3xl font-black text-black shadow-[0_0_30px_rgba(57,255,20,0.5)]">G</span>
          <div className="mt-3 text-3xl font-extrabold tracking-tight">
            Gym<span className="text-neon">lane</span>
          </div>
          <div className="mt-1 text-sm text-gray-300">Smart Gym Management System</div>
        </div>
        <div className="absolute inset-x-0 bottom-0 px-8 pb-12 text-center">
          <div className="font-script text-5xl font-bold leading-tight text-white drop-shadow-lg">
            Stronger<br />Healthier<br />Happier
          </div>
        </div>
        <div className="absolute inset-y-0 right-0 w-1 bg-neon/80" />
      </div>

      {/* Right — form panel */}
      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          {/* Mobile brand (photo panel is hidden on small screens) */}
          <div className="mb-6 text-center lg:hidden">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-neon text-2xl font-black text-black">G</span>
            <div className="mt-2 text-2xl font-extrabold">Gym<span className="text-neon">lane</span></div>
            <div className="text-xs text-gray-400">Smart Gym Management System</div>
          </div>

          {step === 'form' && (
            <div className="mb-6 flex rounded-full border border-white/10 bg-white/[0.04] p-1">
              <button onClick={() => { setMode('login'); setError(''); setInfo(''); }} className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${mode === 'login' ? 'bg-neon text-black shadow-[0_0_18px_rgba(57,255,20,0.35)]' : 'text-gray-300 hover:text-white'}`}>
                Login
              </button>
              <button onClick={() => { setMode('register'); setError(''); setInfo(''); }} className={`flex-1 rounded-full py-2.5 text-sm font-semibold transition ${mode === 'register' ? 'bg-neon text-black shadow-[0_0_18px_rgba(57,255,20,0.35)]' : 'text-gray-300 hover:text-white'}`}>
                Register
              </button>
            </div>
          )}

          <h1 className="text-3xl font-extrabold tracking-tight">
            {step === 'otp' ? 'Verify your email' : step === 'newPassword' ? 'Set a permanent password' : step === 'forgot' ? 'Reset password' : step === 'forgotConfirm' ? 'Enter reset code' : 'Welcome Back!'}
          </h1>
          <p className="mt-1 text-sm text-gray-400">
            {step === 'otp'
              ? `Enter the 6-digit code sent to ${form.email}`
              : step === 'newPassword'
                ? 'Your account needs a permanent password (at least 8 characters, with a lowercase letter and a number).'
                : step === 'forgot'
                  ? 'Enter your email and we will send you a reset code.'
                  : step === 'forgotConfirm'
                    ? 'Enter the code from the email and choose a new password.'
                    : mode === 'login' ? 'Sign in to continue to your account' : 'Create your gym membership account'}
          </p>

          {error && <div className="mt-4 rounded-lg bg-red-900/50 px-3 py-2 text-sm text-red-200">{error}</div>}
          {info && <div className="mt-4 rounded-lg bg-white/[0.06] px-3 py-2 text-sm text-gray-200">{info}</div>}

          {step === 'form' && (
            <form onSubmit={submit} className="mt-6 space-y-4">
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
              <Field label="Email Address">
                <input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} required placeholder="you@example.com" autoComplete="email" />
              </Field>
              <Field label="Password">
                <div className="relative">
                  <input type={showPw ? 'text' : 'password'} className={`${inputCls} pr-12`} value={form.password} onChange={(e) => set('password', e.target.value)} required placeholder="••••••••" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                  <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute inset-y-0 right-0 px-3 text-xs font-semibold text-gray-400 hover:text-white" aria-label={showPw ? 'Hide password' : 'Show password'}>
                    {showPw ? 'Hide' : 'Show'}
                  </button>
                </div>
              </Field>
              {mode === 'register' && (
                <p className="text-xs text-gray-500">Password must be at least 8 characters and include a lowercase letter and a number.</p>
              )}

              {mode === 'login' && (
                <div className="flex items-center justify-between text-sm">
                  <label className="flex cursor-pointer items-center gap-2 text-gray-300">
                    <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-[#39ff14]" />
                    Remember Me
                  </label>
                  <button type="button" onClick={() => { setError(''); setInfo(''); setStep('forgot'); }} className="font-medium text-neon-soft hover:text-neon-light">
                    Forgot Password?
                  </button>
                </div>
              )}

              <Button type="submit" disabled={busy} className="w-full py-3 text-base">
                {busy ? 'Please wait…' : mode === 'login' ? 'Sign In  →' : 'Create my membership'}
              </Button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={submitOtp} className="mt-6 space-y-4">
              <Field label="Verification code">
                <input className={`${inputCls} text-center text-2xl font-bold tracking-[0.5em]`} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} required placeholder="••••••" inputMode="numeric" autoComplete="one-time-code" />
              </Field>
              <Button type="submit" disabled={busy || otp.length !== 6} className="w-full py-3 text-base">
                {busy ? 'Verifying…' : 'Verify & Continue'}
              </Button>
              <div className="flex items-center justify-between text-sm">
                <button type="button" onClick={backToForm} className="font-medium text-gray-400 hover:text-white">Back</button>
                <button type="button" onClick={doResend} disabled={busy || resendIn > 0} className="font-medium text-neon-soft hover:text-neon-light disabled:text-gray-600">
                  {resendIn > 0 ? `Resend code (${resendIn}s)` : 'Resend code'}
                </button>
              </div>
            </form>
          )}

          {step === 'newPassword' && (
            <form onSubmit={submitNewPassword} className="mt-6 space-y-4">
              <Field label="New password">
                <input type="password" className={inputCls} value={newPw} onChange={(e) => setNewPw(e.target.value)} required placeholder="At least 8 characters" autoComplete="new-password" />
              </Field>
              <Field label="Confirm new password">
                <input type="password" className={inputCls} value={newPwConfirm} onChange={(e) => setNewPwConfirm(e.target.value)} required placeholder="Repeat the new password" autoComplete="new-password" />
              </Field>
              <Button type="submit" disabled={busy} className="w-full py-3 text-base">
                {busy ? 'Please wait…' : 'Set password & Continue'}
              </Button>
            </form>
          )}

          {step === 'forgot' && (
            <form onSubmit={submitForgot} className="mt-6 space-y-4">
              <Field label="Email Address">
                <input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} required placeholder="you@example.com" autoComplete="email" />
              </Field>
              <Button type="submit" disabled={busy} className="w-full py-3 text-base">
                {busy ? 'Please wait…' : 'Send reset code'}
              </Button>
              <button type="button" onClick={backToForm} className="w-full text-center text-sm font-medium text-gray-400 hover:text-white">Back to sign in</button>
            </form>
          )}

          {step === 'forgotConfirm' && (
            <form onSubmit={submitForgotConfirm} className="mt-6 space-y-4">
              <Field label="Reset code">
                <input className={`${inputCls} text-center text-2xl font-bold tracking-[0.5em]`} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} required placeholder="••••••" inputMode="numeric" autoComplete="one-time-code" />
              </Field>
              <Field label="New password">
                <input type="password" className={inputCls} value={newPw} onChange={(e) => setNewPw(e.target.value)} required placeholder="At least 8 characters" autoComplete="new-password" />
              </Field>
              <Field label="Confirm new password">
                <input type="password" className={inputCls} value={newPwConfirm} onChange={(e) => setNewPwConfirm(e.target.value)} required placeholder="Repeat the new password" autoComplete="new-password" />
              </Field>
              <Button type="submit" disabled={busy || otp.length !== 6} className="w-full py-3 text-base">
                {busy ? 'Please wait…' : 'Reset password'}
              </Button>
              <button type="button" onClick={backToForm} className="w-full text-center text-sm font-medium text-gray-400 hover:text-white">Back to sign in</button>
            </form>
          )}

          {step === 'form' && mode === 'login' && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-gray-500">
                <span className="h-px flex-1 bg-white/10" />
                Or continue with
                <span className="h-px flex-1 bg-white/10" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button type="button" onClick={() => social('Google')} className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2.5 text-sm font-semibold hover:bg-white/10">
                  <span className="text-base font-black"><span className="text-blue-400">G</span><span className="text-red-400">o</span><span className="text-yellow-400">o</span><span className="text-blue-400">g</span><span className="text-green-400">l</span><span className="text-red-400">e</span></span>
                  Google
                </button>
                <button type="button" onClick={() => social('Apple')} className="flex items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-2.5 text-sm font-semibold hover:bg-white/10">
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.36 12.94c.03 3.1 2.72 4.13 2.76 4.15-.02.07-.43 1.48-1.42 2.93-.86 1.25-1.75 2.5-3.15 2.53-1.38.03-1.82-.82-3.4-.82-1.58 0-2.07.8-3.38.85-1.36.05-2.4-1.36-3.27-2.61C2.73 17.2 1.4 12.6 2.86 9.9c.72-1.33 2-2.17 3.4-2.19.46.01.9.1 1.3.27.9.36 1.5.56 2.1.56.5 0 1.15-.27 1.94-.56.52-.19 1.08-.28 1.63-.27 1.5.02 2.63.78 3.13 1.88-2.62 1.57-2.19 4.35.0 5.35zM13.4 4.1c.6-.73 1-1.74.89-2.75-1.08.05-2.26.72-3 .15-.28-.21-.6-.6-.82-1.06C9.4 1.6 8.5 3.6 8.5 5.6c0 .4.07.82.16 1.2.6.5 1.6.85 2.4.8.6-.05 1.3-.3 1.9-.85.4-.35.8-.8 1.44-1.65z" transform="scale(0.92) translate(1,1)"/></svg>
                  Apple
                </button>
              </div>
              <p className="mt-6 text-center text-sm text-gray-400">
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => setMode('register')} className="font-semibold text-neon-soft hover:text-neon-light">Register Now</button>
              </p>
            </>
          )}

          <p className="mt-6 text-center text-xs leading-relaxed text-gray-500">
            Demo — Admin: admin@gymlane.local / Admin@123 · Member: member@gymlane.local / Member@123
            <br />Sign-in is now via Cognito — on first sign-in you will be asked to set a permanent password.
          </p>
          <p className="mt-3 text-center text-xs text-gray-500">
            Created by <span className="font-semibold text-neon-soft">Gokul Rathod</span>
          </p>
        </div>
      </div>
    </div>
  );
}
