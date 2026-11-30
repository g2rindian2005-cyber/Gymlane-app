// Auth context — AWS Cognito (login/logout, current user, role helpers).
// The Cognito ID token is stored as gymlane_token and sent as the Bearer
// token by api/client.js. Sign-up / email verification (OTP) / forgot
// password run through Cognito (frontend/src/api/cognito.js).
import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';
import {
  confirmForgotPassword as cognitoConfirmForgot,
  confirmSignUp as cognitoConfirmSignUp,
  forgotPassword as cognitoForgot,
  getIdToken,
  getSession,
  resendConfirmationCode,
  signIn as cognitoSignIn,
  signOut as cognitoSignOut,
  signUp as cognitoSignUp,
} from '../api/cognito';

const AuthContext = createContext(null);

async function fetchMe() {
  const { data } = await api.get('/auth/me');
  return {
    id: data.id,
    email: data.email,
    fullName: data.fullName,
    role: data.role,
    member: data.member,
    trainer: data.trainer,
  };
}

function storeToken(token) {
  localStorage.setItem('gymlane_token', token);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('gymlane_user') || 'null');
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const session = await getSession();
        if (!session) return setLoading(false);
        storeToken(session.getIdToken().getJwtToken());
        const me = await fetchMe();
        setUser(me);
        localStorage.setItem('gymlane_user', JSON.stringify(me));
      } catch {
        localStorage.removeItem('gymlane_token');
        localStorage.removeItem('gymlane_user');
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // Sign in. Returns { user } on success, or
  // { challenge: 'NEW_PASSWORD_REQUIRED', completeNewPassword } when the
  // account still has a temporary password (migrated users).
  async function login(email, password) {
    const result = await cognitoSignIn(email, password);
    if (result.challenge === 'NEW_PASSWORD_REQUIRED') {
      return {
        challenge: 'NEW_PASSWORD_REQUIRED',
        completeNewPassword: async (newPassword) => {
          const done = await result.completeNewPassword(newPassword);
          storeToken(done.session.getIdToken().getJwtToken());
          const me = await fetchMe();
          setUser(me);
          localStorage.setItem('gymlane_user', JSON.stringify(me));
          return me;
        },
      };
    }
    storeToken(result.session.getIdToken().getJwtToken());
    const me = await fetchMe();
    setUser(me);
    localStorage.setItem('gymlane_user', JSON.stringify(me));
    return { user: me };
  }

  // Cognito sign-up (sends the email verification code). Returns
  // { userConfirmed }. The caller shows the OTP step, then confirmSignUp.
  async function signUpUser({ email, password, fullName, phone }) {
    return cognitoSignUp({ email, password, fullName, phone });
  }

  // Confirm the email OTP, then sign in and return { user }.
  async function confirmSignUp(email, code, password) {
    await cognitoConfirmSignUp(email, code);
    return login(email, password);
  }

  async function resendCode(email) {
    return resendConfirmationCode(email);
  }

  async function forgotPassword(email) {
    return cognitoForgot(email);
  }

  async function confirmForgotPassword(email, code, newPassword) {
    return cognitoConfirmForgot(email, code, newPassword);
  }

  // Refresh the Cognito session and return a fresh ID token (or null).
  async function refreshToken() {
    const token = await getIdToken();
    if (token) storeToken(token);
    return token;
  }

  function logout() {
    cognitoSignOut();
    localStorage.removeItem('gymlane_token');
    localStorage.removeItem('gymlane_user');
    setUser(null);
  }

  const role = user?.role || null;
  const value = {
    user, role, loading,
    login, logout, refreshToken,
    signUpUser, confirmSignUp, resendCode,
    forgotPassword, confirmForgotPassword,
    isAdmin: role === 'ADMIN',
    isMember: role === 'MEMBER',
    isTrainer: role === 'TRAINER',
    isReceptionist: role === 'RECEPTIONIST',
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
