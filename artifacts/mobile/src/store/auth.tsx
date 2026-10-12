import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { api, USE_MOCK } from '@/src/api';
import { setToken } from '@/src/api/client';
import { restoreMockSession } from '@/src/api/mock/api';
import type { Settings, User } from '@/src/types';

const SESSION_KEY = 'br.session';
type Session = { token: string; userId: string };

async function readSession(): Promise<Session | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? await AsyncStorage.getItem(SESSION_KEY)
        : await SecureStore.getItemAsync(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
async function writeSession(s: Session | null) {
  const raw = s ? JSON.stringify(s) : null;
  if (Platform.OS === 'web') {
    if (raw) await AsyncStorage.setItem(SESSION_KEY, raw);
    else await AsyncStorage.removeItem(SESSION_KEY);
  } else if (raw) await SecureStore.setItemAsync(SESSION_KEY, raw);
  else await SecureStore.deleteItemAsync(SESSION_KEY);
}

type AuthState = {
  status: 'loading' | 'signedOut' | 'signedIn';
  user: User | null;
  settings: Settings | null;
  login: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);

  const applySession = useCallback(async (s: Session) => {
    if (USE_MOCK) restoreMockSession(s.userId);
    else setToken(s.token);
    const me = await api.me();
    setUser(me.user);
    setSettings(me.settings);
    setStatus('signedIn');
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await readSession();
      if (!s) {
        if (!cancelled) setStatus('signedOut');
        return;
      }
      try {
        await applySession(s);
      } catch {
        await writeSession(null);
        if (!cancelled) setStatus('signedOut');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applySession]);

  const login = useCallback(
    async (userId: string) => {
      const res = await api.login({ userId });
      const s = { token: res.token, userId: res.user.id };
      await writeSession(s);
      await applySession(s);
    },
    [applySession],
  );

  const logout = useCallback(async () => {
    await api.logout();
    await writeSession(null);
    qc.clear();
    setUser(null);
    setSettings(null);
    setStatus('signedOut');
  }, [qc]);

  const refreshMe = useCallback(async () => {
    const me = await api.me();
    setUser(me.user);
    setSettings(me.settings);
  }, []);

  const value = useMemo(
    () => ({ status, user, settings, login, logout, refreshMe }),
    [status, user, settings, login, logout, refreshMe],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

/** Signed-in user; throws if used outside an authenticated screen. */
export function useMe(): { user: User; settings: Settings } {
  const { user, settings } = useAuth();
  if (!user || !settings) throw new Error('useMe before sign-in');
  return { user, settings };
}
