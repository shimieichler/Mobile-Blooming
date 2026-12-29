import { usePathname, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NavItem } from '@/src/platform/api';
import { DataIcon } from '@/src/platform/DataIcon';
import { useShell } from '@/src/platform/hooks';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import { Avatar, Button, Divider, IconButton, T } from './ui';

/** Where a menu page opens in this app when it has a screen of its own; any other page opens the general list screen. */
const OWN: Record<string, string> = { '/today': '/work', '/tasks': '/tasks', '/contacts': '/contacts', '/dashboard': '/dashboard', '/calendar': '/calendar', '/team': '/team', '/inbox': '/inbox' };
/** Pages this app has a first part of while the platform still calls them planned: the Inbox shows the calls. */
const STARTED = new Set(['/inbox']);
/** Pages of the platform that are not lists and have no screen here yet. */
const NOT_HERE = new Set(['/payments']);
type Entry = { key: string; label: string; icon?: string; route?: string };

/** Who is offered the office's settings. The platform still decides what each of them may see or change. */
const OFFICE = ['admin', 'manager'];
const WIDTH = 304;

/** Side drawer with the platform's menu, as it serves it to this person. Opens from the trailing edge: right in English, left in Yiddish. */
export function ModuleDrawer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  // iPhone Duo's island and clock can be on the drawer's own edge.
  const edge = rtl.isRTL ? insets.left : insets.right;
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useMe();
  const shell = useShell();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: visible ? 220 : 180, easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [visible, anim]);

  if (!mounted) return null;

  const sections = shell.data?.nav.sidebar.sections ?? [];
  const entry = (i: NavItem): Entry => ({ key: i.key, label: i.label, icon: i.icon, route: (i.soon && !STARTED.has(i.path)) || NOT_HERE.has(i.path) ? undefined : (OWN[i.path] ?? '/list' + i.path) });
  const open = (m: Entry) => {
    onClose();
    if (m.route && m.route !== pathname) router.navigate(m.route as never);
  };

  const row = (m: Entry) => {
    const active = m.route === pathname;
    const enabled = !!m.route;
    return (
      <Pressable
        key={m.key}
        onPress={() => open(m)}
        disabled={!enabled}
        accessibilityRole="button"
        accessibilityLabel={m.label}
        accessibilityState={{ selected: active, disabled: !enabled }}
        style={({ pressed }) => ({
          ...rtl.row,
          alignItems: 'center',
          gap: 12,
          minHeight: 46,
          paddingHorizontal: 12,
          borderRadius: 14,
          ...(active ? c.depth.row : pressed ? c.depth.well : {}),
          marginBottom: 2,
          opacity: enabled ? 1 : 0.45,
        })}
      >
        <DataIcon name={m.icon} size={20} color={active ? c.primary : c.textMuted} />
        <T variant={active ? 'bodyStrong' : 'body'} color={active ? c.primary : undefined} style={{ flex: 1 }}>
          {m.label}
        </T>
        {enabled ? null : (
          <T variant="caption" muted>
            {t('nav.soon')}
          </T>
        )}
      </Pressable>
    );
  };

  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(43,17,41,0.45)', opacity: anim }]} />
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('m.common.back')} />
      <Animated.View
        accessibilityViewIsModal
        style={[
          {
            position: 'absolute',
            top: 0,
            bottom: 0,
            ...rtl.position({ end: 0 }),
            width: WIDTH + edge,
            ...rtl.padding({ end: edge }),
            maxWidth: '86%',
            backgroundColor: c.card,
            ...rtl.radius({ topStart: radius.sheet, bottomStart: radius.sheet }),
            paddingTop: insets.top + 12,
            transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [rtl.translateX(WIDTH + edge), 0] }) }],
          },
          shadow.floating,
        ]}
      >
        <View style={{ ...rtl.row, alignItems: 'center', gap: 12, paddingHorizontal: spacing.lg, paddingBottom: 12 }}>
          <Avatar name={user.name} size={40} />
          <View style={{ flex: 1 }}>
            <T variant="bodyStrong" numberOfLines={1}>
              {user.name}
            </T>
            <T variant="small" muted numberOfLines={1}>
              {user.email}
            </T>
          </View>
          <IconButton label={t('m.common.back')} icon={<X size={22} color={c.text} />} onPress={onClose} />
        </View>
        <Divider />
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.sm, paddingTop: 4, paddingBottom: insets.bottom + 20 }}>
          {row({ key: 'home', label: t('m.tabs.today'), icon: 'house', route: '/' })}
          {shell.isError && !shell.data ? <Button title={t('common.retry')} variant="secondary" onPress={() => void shell.refetch()} style={{ margin: 12 }} /> : null}
          {sections.map((g) => (
            <View key={g.key}>
              <T variant="label" muted style={{ paddingHorizontal: 12, paddingTop: 16, paddingBottom: 6 }}>
                {g.label}
              </T>
              {g.items.map((i) => row(entry(i)))}
            </View>
          ))}
          {OFFICE.includes(user.role) ? (
            <>
              <Divider style={{ marginVertical: 12 }} />
              {row({ key: 'settings', label: t('m.system.title'), icon: 'settings', route: '/system' })}
            </>
          ) : null}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}
