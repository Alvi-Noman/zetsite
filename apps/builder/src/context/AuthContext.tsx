import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { rememberStoreHost } from '@/lib/storefrontLink';

export interface Store {
  id: string;
  name: string;
  /** Platform subdomain, e.g. "acme" for acme.zetsite.com. */
  slug: string;
  /** Always-on platform address, e.g. acme.zetsite.com. */
  defaultDomain?: string;
  /** Connected custom domain chosen as primary, if any. */
  primaryDomain?: string | null;
  /** Where the store is visited: primaryDomain, else defaultDomain. */
  primaryHost?: string;
}

interface User {
  id: string;
  email: string;
  store: Store | null;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string, storeName: string, code: string, subdomain?: string) => Promise<void>;
  /** Sets a new password from an emailed link, and logs in. */
  resetPassword: (email: string, code: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Re-reads the session after the store's addresses change. */
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  function setUser(next: User | null) {
    if (next?.store) rememberStoreHost(next.store.slug, next.store.primaryHost);
    setUserState(next);
  }

  useEffect(() => {
    api
      .get('/auth/me')
      .then((res) => setUser(res.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  async function login(email: string, password: string) {
    const res = await api.post('/auth/login', { email, password });
    queryClient.clear();
    setUser(res.data.user);
  }

  async function signup(email: string, password: string, storeName: string, code: string, subdomain?: string) {
    const res = await api.post('/auth/signup', { email, password, storeName, code, ...(subdomain ? { subdomain } : {}) });
    queryClient.clear();
    setUser(res.data.user);
  }

  async function resetPassword(email: string, code: string, password: string) {
    const res = await api.post('/auth/reset-password', { email, code, password });
    queryClient.clear();
    setUser(res.data.user);
  }

  async function refresh() {
    const res = await api.get('/auth/me');
    setUser(res.data.user);
  }

  async function logout() {
    await api.post('/auth/logout');
    setUser(null);
    queryClient.clear();
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, signup, resetPassword, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
}
