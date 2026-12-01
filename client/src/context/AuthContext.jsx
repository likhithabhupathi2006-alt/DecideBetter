import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const GAP_KEY = 'db_gap'; // days since your previous visit, remembered for this browser session
const readGap = () => Number(sessionStorage.getItem(GAP_KEY) || 0);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [gapDays, setGapDays] = useState(readGap());

  // On every page load, ask the server who the cookie belongs to (there is no token in JavaScript to check).
  useEffect(() => {
    api.me()
      .then((d) => {
        setUser(d.user);
        if (sessionStorage.getItem(GAP_KEY) === null) { sessionStorage.setItem(GAP_KEY, String(d.gapDays || 0)); setGapDays(d.gapDays || 0); }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const onExpired = () => setUser(null);
    window.addEventListener('auth:expired', onExpired);
    return () => window.removeEventListener('auth:expired', onExpired);
  }, []);

  const finish = (d) => {
    setUser(d.user);
    sessionStorage.setItem(GAP_KEY, String(d.gapDays || 0));
    setGapDays(d.gapDays || 0);
  };
  const login = useCallback(async (form) => finish(await api.login(form)), []);
  const register = useCallback(async (form) => finish(await api.register(form)), []);
  const refreshUser = useCallback(async () => { try { setUser((await api.me()).user); } catch { /* ignore */ } }, []);
  const logout = useCallback(async () => {
    try { await api.logout(); } catch { /* cookie is cleared by the server */ }
    sessionStorage.removeItem(GAP_KEY);
    setGapDays(0);
    setUser(null);
  }, []);

  return <AuthContext.Provider value={{ user, loading, gapDays, login, register, logout, refreshUser }}>{children}</AuthContext.Provider>;
}
