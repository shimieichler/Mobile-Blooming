import { ClerkProvider, useAuth as useClerkAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { api, USE_MOCK } from '@/src/api';
import { setToken } from '@/src/api/client';
import { restoreMockSession } from '@/src/api/mock/api';
import { fetchMember } from '@/src/api/member';
import { CLERK_KEY, REAL_SIGN_IN } from './authConfig';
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

/** Signed in with the platform account, but the platform did not let this person in (or did not answer). */
export type AccessProblem = 'notInvited' | 'orgRequired' | 'error';

type AuthState = {
  status: 'loading' | 'signedOut' | 'signedIn' | AccessProblem;
  user: User | null;
  settings: Settings | null;
  /** Demo sign-in only. */
  login: (userId: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (!REAL_SIGN_IN) return <DemoAuthProvider>{children}</DemoAuthProvider>;
  return (
    <ClerkProvider publishableKey={CLERK_KEY} tokenCache={tokenCache}>
      <PlatformAuthProvider>{children}</PlatformAuthProvider>
    </ClerkProvider>
  );
}

/** The sample agent whose tasks and contacts are shown until the screens read the platform's data. */
const SAMPLE_AGENT_ID = 'u3';

/** The web platform's accounts: Clerk holds the session, and the platform's own /me says who the member is. */
function PlatformAuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const { isLoaded, isSignedIn, userId, getToken, signOut } = useClerkAuth();
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    setStatus('loading');
    const result = await fetchMember(() => tokenRef.current());
    if (!isCurrent()) return;
    if (typeof result === 'string') {
      setStatus(result);
      return;
    }
    try {
      restoreMockSession(SAMPLE_AGENT_ID);
      const sample = await api.me();
      if (!isCurrent()) return;
      setUser({ ...sample.user, ...result });
      setSettings(sample.settings);
      setStatus('signedIn');
    } catch {
      if (isCurrent()) setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    let current = true;
    if (isSignedIn) void load(() => current);
    else {
      restoreMockSession(null);
      setUser(null);
      setSettings(null);
      setStatus('signedOut');
    }
    return () => {
      current = false;
    };
  }, [isLoaded, isSignedIn, userId, load]);

  const logout = useCallback(async () => {
    await signOut();
    qc.clear();
  }, [signOut, qc]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      user,
      settings,
      login: async () => {
        throw new Error('Demo sign-in is off');
      },
      logout,
      refreshMe: () => load(),
    }),
    [status, user, settings, logout, load],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function DemoAuthProvider({ children }: { children: React.ReactNode }) {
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
