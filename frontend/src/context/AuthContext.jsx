import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api.js';

const AuthContext = createContext(null);
const TOKEN_KEY = 'placemate-access-token';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const acceptSession = useCallback((data) => {
    window.localStorage.setItem(TOKEN_KEY, data.token);
    setUser(data.user);
  }, []);

  const clearSession = useCallback(() => {
    window.localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!window.localStorage.getItem(TOKEN_KEY)) {
      setLoading(false);
      return;
    }
    let active = true;
    api.get('/auth/me')
      .then(({ data }) => { if (active) setUser(data.data.user); })
      .catch(() => { if (active) clearSession(); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [clearSession]);

  const signIn = useCallback(async (credentials) => {
    const { data } = await api.post('/auth/login', credentials);
    acceptSession(data.data);
  }, [acceptSession]);

  const signUp = useCallback(async (profile) => {
    const { data } = await api.post('/auth/register', profile);
    acceptSession(data.data);
  }, [acceptSession]);

  const signOut = useCallback(async () => {
    try { await api.post('/auth/logout'); } finally { clearSession(); }
  }, [clearSession]);

  const value = useMemo(() => ({ user, loading, signIn, signUp, signOut }), [user, loading, signIn, signUp, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider.');
  return context;
}
