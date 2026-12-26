import { usePathname, useRouter } from 'expo-router';
import { CalendarDays, CheckCheck, CircleDollarSign, Compass, FolderKanban, Handshake, Home, House, Inbox, KeyRound, LayoutDashboard, Megaphone, Network, Settings, Sparkles, SquareCheck, Tag, UserRound, Users, Workflow, X } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import { Avatar, Divider, IconButton, T } from './ui';

/** `route`: a screen in this app. Without one the module has no mobile screen yet and shows as coming soon. */
type Module = { key: string; icon: React.ComponentType<{ size: number; color: string }>; route?: string };

/** The web platform's menu (seed/nav.json), same names, icons and order. */
const GROUPS: { key: string; items: Module[] }[] = [
  {
    key: 'overview',
    items: [
      { key: 'm.tabs.today', icon: Home, route: '/' },
      { key: 'm.menu.dashboard', icon: LayoutDashboard },
      { key: 'm.menu.today', icon: CheckCheck },
    ],
  },
  {
    key: 'pipeline_lists',
    items: [
      { key: 'm.menu.sellers', icon: Tag },
      { key: 'm.menu.buyers', icon: KeyRound },
      { key: 'm.menu.deals', icon: Handshake },
    ],
  },
  {
    key: 'work',
    items: [
      { key: 'm.menu.projects', icon: FolderKanban },
      { key: 'm.menu.tasks', icon: SquareCheck, route: '/tasks' },
      { key: 'm.menu.calendar', icon: CalendarDays },
      { key: 'm.menu.inbox', icon: Inbox, route: '/inbox' },
      { key: 'm.menu.ai', icon: Sparkles, route: '/assistant' },
    ],
  },
  {
    key: 'people_places',
    items: [
      { key: 'm.menu.contacts', icon: UserRound, route: '/contacts' },
      { key: 'm.menu.properties', icon: House },
    ],
  },
  {
    key: 'admin',
    items: [
      { key: 'm.menu.team', icon: Users },
      { key: 'm.menu.payments', icon: CircleDollarSign },
      { key: 'm.menu.automations', icon: Workflow },
    ],
  },
  {
    key: 'coming_soon',
    items: [
      { key: 'm.menu.campaigns', icon: Megaphone },
      { key: 'm.menu.matching', icon: Network },
      { key: 'm.menu.areas', icon: Compass },
    ],
  },
];
const SETTINGS: Module = { key: 'm.settings.title', icon: Settings, route: '/settings' };
const WIDTH = 304;

/** Side drawer with every module. Opens from the trailing edge: right in English, left in Yiddish. */
export function ModuleDrawer({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const pathname = usePathname();
  const { user } = useMe();
  const anim = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) setMounted(true);
    Animated.timing(anim, { toValue: visible ? 1 : 0, duration: visible ? 220 : 180, easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (finished && !visible) setMounted(false);
    });
  }, [visible, anim]);

  if (!mounted) return null;

  const open = (m: Module) => {
    onClose();
    if (m.route && m.route !== pathname) router.navigate(m.route as never);
  };

  const row = (m: Module) => {
    const active = m.route === pathname;
    const enabled = !!m.route;
    const Icon = m.icon;
    return (
      <Pressable
        key={m.key}
        onPress={() => open(m)}
        disabled={!enabled}
        accessibilityRole="button"
        accessibilityLabel={t(m.key)}
        accessibilityState={{ selected: active, disabled: !enabled }}
        style={({ pressed }) => ({
          ...rtl.row,
          alignItems: 'center',
          gap: 12,
          minHeight: 46,
          paddingHorizontal: 12,
          borderRadius: 14,
          backgroundColor: active || pressed ? c.primarySoft : 'transparent',
          opacity: enabled ? 1 : 0.45,
        })}
      >
        <Icon size={20} color={active ? c.primary : c.textMuted} />
        <T variant={active ? 'bodyStrong' : 'body'} color={active ? c.primary : undefined} style={{ flex: 1 }}>
          {t(m.key)}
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
            width: WIDTH,
            maxWidth: '86%',
            backgroundColor: c.card,
            ...rtl.radius({ topStart: radius.sheet, bottomStart: radius.sheet }),
            paddingTop: insets.top + 12,
            transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [rtl.translateX(WIDTH), 0] }) }],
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
          {GROUPS.map((g) => (
            <View key={g.key}>
              <T variant="label" muted style={{ paddingHorizontal: 12, paddingTop: 16, paddingBottom: 6 }}>
                {t(`m.menu.group.${g.key}`)}
              </T>
              {g.items.map(row)}
            </View>
          ))}
          <Divider style={{ marginVertical: 12 }} />
          {row(SETTINGS)}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}
