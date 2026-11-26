'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, setStoredTokens } from '@/lib/api';
import { User } from '@/lib/types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: { name: string; email: string; password: string; jobTitle?: string }) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = useCallback(async () => {
    try {
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('sp_access_token') : null;
      if (!token) {
        setUser(null);
        return;
      }
      const data = await apiRequest<{ user: User }>('/auth/me');
      setUser(data.user);
    } catch {
      setUser(null);
      setStoredTokens(null, null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (email: string, password: string) => {
    const data = await apiRequest<{ user: User; accessToken: string; refreshToken: string }>('/auth/login', {
      method: 'POST',
      skipAuthRetry: true,
      body: JSON.stringify({ email, password }),
    });
    setStoredTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    return data.user;
  }, []);

  const register = useCallback(
    async (payload: { name: string; email: string; password: string; jobTitle?: string }) => {
      const data = await apiRequest<{ user: User; accessToken: string; refreshToken: string }>('/auth/register', {
        method: 'POST',
        skipAuthRetry: true,
        body: JSON.stringify(payload),
      });
      setStoredTokens(data.accessToken, data.refreshToken);
      setUser(data.user);
      return data.user;
    },
    []
  );

  const logout = useCallback(async () => {
    const refreshToken = typeof window !== 'undefined' ? window.localStorage.getItem('sp_refresh_token') : null;
    try {
      await apiRequest('/auth/logout', {
        method: 'POST',
        skipAuthRetry: true,
        body: JSON.stringify({ refreshToken }),
      });
    } catch {
      // Ignore logout network errors
    } finally {
      setStoredTokens(null, null);
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
