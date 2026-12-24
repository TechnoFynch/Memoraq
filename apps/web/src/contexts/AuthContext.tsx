'use client';

import { authService, LoginPayload, RegisterPayload } from '@/services/auth.service';
import { User } from '@/types';
import { env } from '@/lib/env';
import { getAccessToken, setAccessToken } from '@/lib/auth';
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';

interface AuthContextValue {
  user: User | null;
  accessToken: string | null;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<void>;
  register: (payload: RegisterPayload) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [accessTokenState, setAccessTokenState] = useState<string | null>(() => getAccessToken());
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    setAccessTokenState(getAccessToken());
    try {
      const current = await authService.getCurrentUser();
      setUser(current);
    } finally {
      setAccessTokenState(getAccessToken());
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (payload: LoginPayload) => {
    const res = await authService.login(payload);
    const token = res.data?.accessToken ?? res.data?.token ?? null;
    setAccessToken(token);
    setAccessTokenState(token);
    if (res.data?.user) {
      setUser(res.data.user);
    }
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const res = await authService.register(payload);
    const token = res.data?.accessToken ?? res.data?.token ?? null;
    if (env.useMockApi) {
      setAccessToken(token);
      setAccessTokenState(token);
    }
    if (env.useMockApi && res.data?.user) {
      setUser(res.data.user);
    }
  }, []);

  const logout = useCallback(() => {
    void authService.logout();
    setAccessTokenState(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, accessToken: accessTokenState, isLoading, login, register, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
