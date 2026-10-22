import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api.js';
const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState({ provider: '', configured: false, googleEnabled: false });
  const [recovery, setRecovery] = useState(false);
  const [authError, setAuthError] = useState('');
  const clearUser = useCallback(() => { setUser(null); setRecovery(false); }, []);
  useEffect(() => {
    let active = true;
    api.session().then((r) => { if (active) { setUser(r.user); setAuth(r.auth); setRecovery(r.recovery); } })
      .catch((error) => { if (active) setAuthError(error.message); }).finally(() => { if (active) setLoading(false); });
    window.addEventListener('cc-logout', clearUser);
    return () => { active = false; window.removeEventListener('cc-logout', clearUser); };
  }, [clearUser]);
  const enter = async (path, body) => {
    const result = await api.post(path, body);
    if (result.user) { setUser(result.user); setRecovery(false); setAuthError(''); }
    return result;
  };
  const logout = async () => {
    try { await api.post('/auth/logout'); clearUser(); setAuthError(''); return true; }
    catch { setAuthError('No pudimos cerrar la sesión. Revisá tu conexión e intentá nuevamente.'); return false; }
  };
  return <Ctx.Provider value={{ user, loading, auth, recovery, authError, logout, clearUser, login: (body) => enter('/auth/login', body), register: (body) => enter('/auth/register', body) }}>{children}</Ctx.Provider>;
}
