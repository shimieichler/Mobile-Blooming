import { ClerkProvider, useAuth as useClerkAuth } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { api } from '@/src/api';
import { setLiveSession } from '@/src/api/live';
import { restoreMockSession } from '@/src/api/mock/api';
import { buildSeed } from '@/src/api/mock/seed';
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

/** The office thresholds are not served to the app yet; only screens that are not connected read them. */
const DEFAULT_SETTINGS = buildSeed(0).settings;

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
    // A list saved on this phone by someone else must never show for this person.
    if (qc.getQueryData(['member']) !== result.id) qc.clear();
    qc.setQueryData(['member'], result.id);
    setLiveSession({ memberId: result.id, getToken: () => tokenRef.current() });
    setUser({ ...result, phone: null, language: 'en' });
    setSettings(DEFAULT_SETTINGS);
    setStatus('signedIn');
  }, [qc]);

  useEffect(() => {
    if (!isLoaded) return;
    let current = true;
    if (isSignedIn) void load(() => current);
    else {
      // Nothing of one person's data may stay for the next.
      setLiveSession(null);
      qc.clear();
      setUser(null);
      setSettings(null);
      setStatus('signedOut');
    }
    return () => {
      current = false;
    };
  }, [isLoaded, isSignedIn, userId, load, qc]);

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
    restoreMockSession(s.userId);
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
