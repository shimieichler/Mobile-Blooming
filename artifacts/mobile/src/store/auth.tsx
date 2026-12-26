import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { setLiveSession } from '@/src/api/live';
import { fetchMember } from '@/src/api/member';
import { endSession, passwordSignIn } from '@/src/api/signIn';
import type { User } from '@/src/types';

/** The platform session's token. */
const TOKEN_KEY = 'br.platform-token';

/** Secure storage on a phone; the browser preview has none, so it uses ordinary storage. */
const store = {
  get: (key: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(key) : SecureStore.getItemAsync(key)),
  set: (key: string, value: string | null) => {
    if (value === null) return Platform.OS === 'web' ? AsyncStorage.removeItem(key) : SecureStore.deleteItemAsync(key);
    return Platform.OS === 'web' ? AsyncStorage.setItem(key, value) : SecureStore.setItemAsync(key, value);
  },
};

/** What the removed demo sign-in left on a phone: its session and its sample records. */
async function clearDemo(): Promise<void> {
  await store.set('br.session', null);
  const old = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('br.mock.'));
  if (old.length) await AsyncStorage.multiRemove(old);
}

/** Signed in with the platform account, but the platform did not let this person in (or did not answer). */
export type AccessProblem = 'notInvited' | 'orgRequired' | 'error';

type AuthState = {
  status: 'loading' | 'signedOut' | 'signedIn' | AccessProblem;
  user: User | null;
  /** Throws SignInError when it is refused. */
  signIn: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

/** The web platform's accounts: this phone keeps the session's token, and the platform's own /me says who the member is. */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const tokenRef = useRef<string | null>(null);
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [user, setUser] = useState<User | null>(null);

  /** Leaves the session `token` on this phone; does nothing when another one has replaced it. */
  const forget = useCallback(
    async (token: string | null) => {
      if (tokenRef.current !== token) return;
      tokenRef.current = null;
      // Nothing of one person's data may stay for the next.
      setLiveSession(null);
      qc.clear();
      setUser(null);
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
    setStatus('signedIn');
  }, [qc, forget]);

  useEffect(() => {
    let current = true;
    void clearDemo().catch(() => undefined);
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
      signIn,
      logout,
      refreshMe: load,
    }),
    [status, user, signIn, logout, load],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(AuthContext);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}

/** Signed-in user; throws if used outside an authenticated screen. */
export function useMe(): { user: User } {
  const { user } = useAuth();
  if (!user) throw new Error('useMe before sign-in');
  return { user };
}
