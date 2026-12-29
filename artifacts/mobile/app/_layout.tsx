import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import {
  NotoSansHebrew_400Regular,
  NotoSansHebrew_500Medium,
  NotoSansHebrew_600SemiBold,
  NotoSansHebrew_700Bold,
} from '@expo-google-fonts/noto-sans-hebrew';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { defaultShouldDehydrateQuery, focusManager, QueryClient, type Query } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavigationTheme, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { AccessScreen } from '@/src/components/AccessScreen';
import { DrawerHost } from '@/src/components/ModuleDrawer';
import { ToastProvider } from '@/src/components/ui';
import { AssistantProvider } from '@/src/assistant/AssistantProvider';
import { CallsProvider } from '@/src/features/calls';
import { MapHost } from '@/src/features/MapHost';
import { SideTabs } from '@/src/features/SideTabs';
import { loadSignInPhoto } from '@/src/features/signInPhoto';
import { setupI18n } from '@/src/i18n';
import { AuthProvider, useAuth } from '@/src/store/auth';
import { PLATFORM_URL } from '@/src/store/authConfig';
import { WorkProvider } from '@/src/work/run';
import { loadThemePref, ThemeProvider, useTheme, type ThemePref } from '@/src/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, gcTime: 24 * 3600 * 1000, retry: 1 },
  },
});
// Coming back to the app refreshes what is on screen.
if (Platform.OS !== 'web') AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
// Saved lists are dropped when the app changes to another platform address.
const CACHE_FOR = `4:${PLATFORM_URL}`;
// Pages and their rows are too big for the phone's small store, and are read again on opening.
const NOT_KEPT = ['page', 'rows', 'options', 'addressLookup'];
const shouldDehydrateQuery = (q: Query) => defaultShouldDehydrateQuery(q) && !NOT_KEPT.includes(String(q.queryKey[0]));
const persister = createAsyncStoragePersister({ storage: AsyncStorage, key: 'br.query-cache' });

function Gate() {
  const { status } = useAuth();
  const { c, isRTL } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'loading') return;
    const inAuth = segments[0] === '(auth)';
    if (status === 'signedOut' && !inAuth) router.replace('/(auth)/login');
    else if (status === 'signedIn' && inAuth) router.replace('/(tabs)');
  }, [status, segments, router]);

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
        <ActivityIndicator color={c.primary} />
      </View>
    );
  }

  if (status === 'notInvited' || status === 'orgRequired' || status === 'error') return <AccessScreen problem={status} />;

  return (
    <DrawerHost on={status === 'signedIn'}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: c.bg },
          // Pushed screens enter from the trailing edge; the native default is tied to the native RTL flag we keep off.
          animation: isRTL ? 'slide_from_left' : 'slide_from_right',
        }}
      >
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="(auth)/login" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'signedIn'}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="tasks" />
          <Stack.Screen name="list/[...path]" />
          <Stack.Screen name="row/[type]/[id]" />
          <Stack.Screen name="work/[id]" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="task/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="task/[id]" />
          <Stack.Screen name="task/[id]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="contact/[id]" />
          <Stack.Screen name="contact/[id]/edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="team/index" />
          <Stack.Screen name="team/[id]" />
          <Stack.Screen name="dashboard" />
          <Stack.Screen name="calendar" />
          <Stack.Screen name="map" options={{ animation: 'fade', gestureEnabled: false }} />
          <Stack.Screen name="alerts" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="system/index" />
          <Stack.Screen name="system/[section]" />
          <Stack.Screen name="ask" options={{ animation: 'slide_from_bottom' }} />
        </Stack.Protected>
      </Stack>
      {status === 'signedIn' ? <MapHost /> : null}
      {status === 'signedIn' ? <SideTabs /> : null}
    </DrawerHost>
  );
}

function Themed({ children }: { children: React.ReactNode }) {
  const { c } = useTheme();
  // What is behind the app, and the lines of the navigation, are white unless told the theme chosen in the app.
  useEffect(() => {
    if (Platform.OS !== 'web') SystemUI.setBackgroundColorAsync(c.bg).catch(() => {});
  }, [c.bg]);
  const navigation = useMemo(() => {
    const base = c.isDark ? DarkTheme : DefaultTheme;
    return { ...base, colors: { ...base.colors, primary: c.primary, background: c.bg, card: c.card, text: c.text, border: c.border } };
  }, [c]);
  return (
    <NavigationTheme value={navigation}>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar style={c.isDark ? 'light' : 'dark'} />
        {children}
      </View>
    </NavigationTheme>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    NotoSansHebrew_400Regular,
    NotoSansHebrew_500Medium,
    NotoSansHebrew_600SemiBold,
    NotoSansHebrew_700Bold,
  });
  const [boot, setBoot] = useState<{ theme: ThemePref } | null>(null);

  useEffect(() => {
    loadSignInPhoto();
    (async () => {
      await setupI18n();
      const theme = await loadThemePref();
      setBoot({ theme });
    })();
  }, []);

  const ready = (fontsLoaded || !!fontError) && !!boot;
  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 24 * 3600 * 1000, buster: CACHE_FOR, dehydrateOptions: { shouldDehydrateQuery } }}>
          <GestureHandlerRootView style={{ flex: 1 }}>
            <KeyboardProvider>
              <ThemeProvider initialTheme={boot!.theme}>
                <Themed>
                  <ToastProvider>
                    <AuthProvider>
                      <CallsProvider>
                        <WorkProvider>
                          <AssistantProvider>
                            <Gate />
                          </AssistantProvider>
                        </WorkProvider>
                      </CallsProvider>
                    </AuthProvider>
                  </ToastProvider>
                </Themed>
              </ThemeProvider>
            </KeyboardProvider>
          </GestureHandlerRootView>
        </PersistQueryClientProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
