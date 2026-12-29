/**
 * The web's own map as a screen of this app (Shimi, Dec 29): every map function lives there, once. It opens on the first visit,
 * signed in by a one-time code, and then stays open under the other screens, because every opening of a Google map is paid
 * for and Back must return to the same place. Records it opens are this app's own pages; the phone's location and compass
 * are handed to it, so the person is asked once.
 */
import * as Location from 'expo-location';
import { usePathname, useRouter } from 'expo-router';
import { StatusBar, useVerticalBarEdgeIOS } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { EmptyState, ErrorState, Screen, T } from '@/src/components/ui';
import type { RowsRequest } from '@/src/platform/api';
import { useOpenRow } from '@/src/platform/open';
import { useRefreshRecords } from '@/src/platform/writes';
import { useAuth } from '@/src/store/auth';
import { PLATFORM_URL } from '@/src/store/authConfig';
import { useTheme } from '@/src/theme/ThemeProvider';
import { openUrl } from '@/src/utils/phone';
import { useWork } from '@/src/work/run';
import { mapPageScript, mapRoom } from './mapPage';
import { SIDE_TABS } from './SideTabs';

/** Work mode started on the map: the list as the map shows it, or the homes picked from it. */
type MapRun = { request: RowsRequest; name: string; entity: string; items: string[]; columns: string[]; primary: string | null; total: number | null; picked: boolean };
/** What the map page tells this app (the web's lib/in-app.ts, and mapPage.ts for work mode). */
type Said = { type: 'ready' | 'back' | 'signedOut' | 'failed' } | { type: 'open'; row: { type: string; id: string } } | { type: 'watch'; on: boolean } | { type: 'work'; run: MapRun };
/** A page that has not shown its map by now is taken as failed. */
const SLOW_MS = 45_000;
/** A page signed out again this soon will not stay signed in, so it is not tried again by itself. */
const AGAIN_MS = 20_000;
/** The page's own messages. Android gives the sender without a path, so without the slash an iPhone has after it. */
const ours = (url: string) => url === PLATFORM_URL || url.startsWith(PLATFORM_URL + '/');

export function MapHost() {
  const shown = usePathname() === '/map';
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (shown) setOpened(true);
  }, [shown]);
  return opened ? <MapView shown={shown} /> : null;
}

function MapView({ shown }: { shown: boolean }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const openRow = useOpenRow();
  const refresh = useRefreshRecords();
  const work = useWork();
  const { getMapCode } = useAuth();
  const web = useRef<WebView<object>>(null);
  const [page, setPage] = useState<{ uri: string; n: number } | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const started = useRef(0);
  const run = useRef(0);

  const start = useCallback(async () => {
    const mine = ++run.current;
    started.current = Date.now();
    setState('loading');
    setPage(null);
    try {
      const code = await getMapCode();
      if (run.current !== mine) return;
      // after the #, so the code reaches no server log
      setPage({ uri: `${PLATFORM_URL}/from-app#code=${encodeURIComponent(code)}&top=${Math.round(insets.top)}&bottom=${Math.round(insets.bottom)}`, n: mine });
    } catch {
      if (run.current === mine) setState('failed');
    }
  }, [getMapCode, insets.top, insets.bottom]);
  const first = useRef(true);
  useEffect(() => {
    if (!first.current || Platform.OS === 'web') return;
    first.current = false;
    void start();
  }, [start]);
  useEffect(() => {
    if (state !== 'loading' || !page) return;
    const timer = setTimeout(() => setState('failed'), SLOW_MS);
    return () => clearTimeout(timer);
  }, [state, page]);

  // The map goes under iPhone Duo's clock and tabs bar; what is on the map stays beside them.
  const bar = useVerticalBarEdgeIOS() ? SIDE_TABS : 0;
  const onLeft = insets.left > insets.right;
  const room = mapRoom({ ...insets, left: onLeft ? Math.max(insets.left, bar) : insets.left, right: onLeft ? insets.right : Math.max(insets.right, bar) });
  useEffect(() => {
    if (state !== 'ready') return;
    web.current?.injectJavaScript(room);
  }, [state, room]);

  // The phone's place and compass, only while the map asks for them and is on the screen.
  const [watch, setWatch] = useState(false);
  useEffect(() => {
    if (!watch || !shown) return;
    let on = true;
    const stops: Location.LocationSubscription[] = [];
    const say = (name: string, value: unknown) => on && web.current?.injectJavaScript(`window.bloomingApp && window.bloomingApp.${name}(${JSON.stringify(value)}); true;`);
    const keep = (s: Location.LocationSubscription) => (on ? void stops.push(s) : s.remove());
    void (async () => {
      try {
        const { granted } = await Location.requestForegroundPermissionsAsync();
        if (!granted) return void say('noPlace', true);
        keep(await Location.watchPositionAsync({ accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 1, timeInterval: 1000 }, ({ coords }) => say('place', { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy ?? 30, heading: (coords.heading ?? -1) < 0 ? null : coords.heading, speed: coords.speed })));
        // A phone without a compass still shows the place.
        keep(await Location.watchHeadingAsync((h) => say('facing', h.trueHeading >= 0 ? h.trueHeading : h.magHeading)));
      } catch {
        if (!stops.length) say('noPlace', false);
      }
    })();
    return () => {
      on = false;
      stops.forEach((s) => s.remove());
    };
  }, [watch, shown]);

  // What was made on the map shows in the lists here.
  const was = useRef(shown);
  useEffect(() => {
    if (was.current && !shown) refresh();
    was.current = shown;
  }, [shown, refresh]);

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  const hear = (e: WebViewMessageEvent) => {
    if (!ours(e.nativeEvent.url)) return;
    let said: Said;
    try {
      said = JSON.parse(e.nativeEvent.data) as Said;
    } catch {
      return;
    }
    if (said.type === 'ready') {
      // Said again after the page reloads itself, which forgets its sides.
      web.current?.injectJavaScript(room);
      setState('ready');
    } else if (said.type === 'back') back();
    else if (said.type === 'open') openRow(said.row)?.();
    else if (said.type === 'watch') setWatch(said.on);
    else if (said.type === 'work') {
      const { request, name, entity, columns, primary, items, total, picked } = said.run;
      work.start({ request, name, answer: { entity, columns, primary }, known: items, selected: picked ? items : [], total: picked ? Infinity : (total ?? items.length) });
    }
    else if (said.type === 'signedOut' && Date.now() - started.current > AGAIN_MS) void start();
    else setState('failed');
  };

  return (
    <View pointerEvents={shown ? 'auto' : 'none'} accessibilityElementsHidden={!shown} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'} style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, ...(shown ? {} : { opacity: 0, zIndex: -1 }) }]}>
      {shown && state === 'ready' ? <StatusBar style="light" /> : null}
      {page ? (
        <WebView<object>
          key={page.n}
          ref={web}
          source={{ uri: page.uri }}
          onMessage={hear}
          injectedJavaScriptBeforeContentLoaded={mapPageScript}
          // Again for a phone that skipped the first; it runs once.
          injectedJavaScript={mapPageScript}
          onError={() => setState('failed')}
          onHttpError={(e) => (e.nativeEvent.url.startsWith(PLATFORM_URL) && e.nativeEvent.statusCode >= 500 ? setState('failed') : undefined)}
          onContentProcessDidTerminate={() => void start()}
          onRenderProcessGone={() => void start()}
          onShouldStartLoadWithRequest={(r) => {
            if (ours(r.url) || r.url.startsWith('about:') || r.isTopFrame === false) return true;
            void openUrl(r.url);
            return false;
          }}
          onOpenWindow={(e) => void openUrl(e.nativeEvent.targetUrl)}
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          domStorageEnabled
          bounces={false}
          overScrollMode="never"
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          allowsBackForwardNavigationGestures={false}
          style={{ flex: 1, backgroundColor: c.bg }}
        />
      ) : null}
      {Platform.OS === 'web' || state !== 'ready' ? (
        <Screen style={StyleSheet.absoluteFill}>
          <ScreenHeader onBack={back} />
          {Platform.OS === 'web' ? (
            <EmptyState title={t('m.map.onPhone')} />
          ) : state === 'failed' ? (
            <ErrorState title={t('m.map.failed')} body={t('m.map.failedBody')} retryLabel={t('common.retry')} onRetry={() => void start()} />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
              <ActivityIndicator color={c.primary} />
              <T muted>{t('m.map.loading')}</T>
            </View>
          )}
        </Screen>
      ) : null}
    </View>
  );
}
