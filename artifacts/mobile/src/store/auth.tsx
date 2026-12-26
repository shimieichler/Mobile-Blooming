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
import { endSession, passwordSignIn } from '@/src/api/signIn';
import { REAL_SIGN_IN } from './authConfig';
import type { Settings, User } from '@/src/types';

/** The demo sign-in's session, and the platform session's token. */
const SESSION_KEY = 'br.session';
const TOKEN_KEY = 'br.platform-token';
type Session = { token: string; userId: string };

/** Secure storage on a phone; the browser preview has none, so it uses ordinary storage. */
const store = {
  get: (key: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string | null) => {
    if (value === null) return Platform.OS === 'web' ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key);
    return Platform.OS === 'web' ? AsyncStorage.setItem(key, value) : SecureStore.setItemAsync(key, value);
  },
};
async function readSession(): Promise<Session | null> {
  try {
    const raw = await store.get(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
const writeSession = (s: Session | null) => store.set(SESSION_KEY, s ? JSON.stringify(s) : null);

/** Signed in with the platform account, but the platform did not let this person in (or did not answer). */
export type AccessProblem = 'notInvited' | 'orgRequired' | 'error';

type AuthState = {
  status: 'loading' | 'signedOut' | 'signedIn' | AccessProblem;
  user: User | null;
  settings: Settings | null;
  /** Demo sign-in only. */
  login: (userId: string) => Promise<void>;
  /** Platform sign-in; throws SignInError when it is refused. */
  signIn: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  return REAL_SIGN_IN ? <PlatformAuthProvider>{children}</PlatformAuthProvider> : <DemoAuthProvider>{children}</DemoAuthProvider>;
}

/** The office thresholds are not served to the app yet; only screens that are not connected read them. */
const DEFAULT_SETTINGS = buildSeed(0).settings;

/** The web platform's accounts: this phone keeps the session's token, and the platform's own /me says who the member is. */
function PlatformAuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);

  /** Leaves the session `token` on this phone; does nothing when another one has replaced it. */
  const forget = useCallback(
    async (token: string | null) => {
      if (tokenRef.current !== token) return;
      tokenRef.current = null;
      // Nothing of one person's data may stay for the next.
      setLiveSession(null);
      qc.clear();
      setUser(null);
      setSettings(null);
      setStatus('signedOut');
      await store.set(TOKEN_KEY, null);
    },
    [qc],
  );

  const load = useCallback(async () => {
    const token = tokenRef.current;
    if (!token) return forget(null);
    setStatus('loading');
    const result = await fetchMember(async () => token);
    if (tokenRef.current !== token) return;
    if (result === 'signedOut') return forget(token);
    if (typeof result === 'string') {
      setStatus(result);
      return;
    }
    // A list saved on this phone by someone else must never show for this person.
    if (qc.getQueryData(['member']) !== result.id) qc.clear();
    qc.setQueryData(['member'], result.id);
    setLiveSession({ memberId: result.id, getToken: async () => token, onEnded: () => void forget(token) });
    setUser({ ...result, phone: null, language: 'en' });
    setSettings(DEFAULT_SETTINGS);
    setStatus('signedIn');
  }, [qc, forget]);

  useEffect(() => {
    let current = true;
    void (async () => {
      const token = await store.get(TOKEN_KEY).catch(() => null);
      if (!current) return;
      tokenRef.current = token;
      await load();
    })();
    return () => {
      current = false;
    };
  }, [load]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const token = await passwordSignIn(email, password);
      await store.set(TOKEN_KEY, token);
      tokenRef.current = token;
      await load();
    },
    [load],
  );

  const logout = useCallback(async () => {
    const token = tokenRef.current;
    if (token) await endSession(token);
    await forget(token);
  }, [forget]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      user,
      settings,
      login: async () => {
        throw new Error('Demo sign-in is off');
      },
      signIn,
      logout,
      refreshMe: load,
    }),
    [status, user, settings, signIn, logout, load],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** The demo has no passwords. */
const noPlatform = async () => {
  throw new Error('Platform sign-in is off');
};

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
    () => ({ status, user, settings, login, signIn: noPlatform, logout, refreshMe }),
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
