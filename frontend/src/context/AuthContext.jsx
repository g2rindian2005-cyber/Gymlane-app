// Auth context — login/logout, current user, role helpers.
import { createContext, useContext, useEffect, useState } from 'react';
import api from '../api/client';

const AuthContext = createContext(null);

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
      const token = localStorage.getItem('gymlane_token');
      if (!token) return setLoading(false);
      try {
        const { data } = await api.get('/auth/me');
        setUser({ id: data.id, email: data.email, fullName: data.fullName, role: data.role, member: data.member, trainer: data.trainer });
        localStorage.setItem('gymlane_user', JSON.stringify({ id: data.id, email: data.email, fullName: data.fullName, role: data.role }));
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

  async function login(email, password) {
    const { data } = await api.post('/auth/login', { email, password });
    localStorage.setItem('gymlane_token', data.token);
    localStorage.setItem('gymlane_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  async function register(payload) {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('gymlane_token', data.token);
    localStorage.setItem('gymlane_user', JSON.stringify(data.user));
    setUser(data.user);
    return data;
  }

  function logout() {
    localStorage.removeItem('gymlane_token');
    localStorage.removeItem('gymlane_user');
    setUser(null);
  }

  const role = user?.role || null;
  const value = {
    user, role, loading, login, register, logout,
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
