// Axios client — attaches the Cognito ID token, unwraps errors.
// On a 401, tries once to refresh the Cognito session and retry the
// request; only when that fails does it send the user back to /login.
import axios from 'axios';
import { getIdToken } from './cognito';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('gymlane_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (err) => {
    const original = err.config;
    if (err.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      try {
        const fresh = await getIdToken();
        const current = localStorage.getItem('gymlane_token');
        if (fresh && fresh !== current) {
          localStorage.setItem('gymlane_token', fresh);
          original.headers.Authorization = `Bearer ${fresh}`;
          return api(original);
        }
      } catch {
        // Refresh failed — fall through to the login redirect below.
      }
    }
    if (err.response?.status === 401) {
      localStorage.removeItem('gymlane_token');
      localStorage.removeItem('gymlane_user');
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
