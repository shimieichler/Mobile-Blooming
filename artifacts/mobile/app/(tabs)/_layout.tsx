import { BlurView } from 'expo-blur';
import { Tabs, useRouter } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { Briefcase, Home, MessageCircle, Sparkles, Users } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NATIVE_TABS, PILL_HEIGHT, PILL_MARGIN } from '@/src/features/tabBar';
import { useTheme } from '@/src/theme/ThemeProvider';
import { shadow } from '@/src/theme/tokens';

/** Keep Home as the initial tab regardless of the (direction-dependent) trigger order below. */
export const unstable_settings = { anchor: 'index' };

type TabDef = { name: string; label: string; sf: { default: string; selected: string }; lucide: React.ComponentType<{ size: number; color: string }>; /** Opens a full page over the tabs, with a way back, in place of a tab of its own. */ page?: '/ask' };

function useTabDefs(): TabDef[] {
  const { t } = useTranslation();
  const { isRTL } = useTheme();
  const tabs: TabDef[] = [
    { name: 'index', label: t('m.tabs.today'), sf: { default: 'house', selected: 'house.fill' }, lucide: Home },
    { name: 'work', label: t('m.tabs.work'), sf: { default: 'briefcase', selected: 'briefcase.fill' }, lucide: Briefcase },
    { name: 'contacts', label: t('m.tabs.contacts'), sf: { default: 'person.2', selected: 'person.2.fill' }, lucide: Users },
    { name: 'inbox', label: t('m.tabs.inbox'), sf: { default: 'bubble.left', selected: 'bubble.left.fill' }, lucide: MessageCircle },
    { name: 'assistant', label: t('m.tabs.assistant'), sf: { default: 'sparkles', selected: 'sparkles' }, lucide: Sparkles, page: '/ask' },
  ];
  // Both tab bars lay triggers out physically left→right, so in Yiddish the first tab must be listed last.
  return isRTL ? tabs.reverse() : tabs;
}

/** iOS 26+: the system Liquid Glass pill, tinted plum. */
function NativeTabLayout({ tabs }: { tabs: TabDef[] }) {
  const { c, font } = useTheme();
  const router = useRouter();
  return (
    <NativeTabs
      backBehavior="initialRoute"
      tintColor={c.primary}
      iconColor={{ default: c.textMuted, selected: c.primary }}
      labelStyle={{ ...font('600'), fontSize: 11 }}
      minimizeBehavior="onScrollDown"
      // The glass follows the phone's own light/dark setting unless it is told the theme chosen in the app.
      unstable_nativeProps={{ colorScheme: c.isDark ? 'dark' : 'light' }}
    >
      {tabs.map((tab) => (
        <NativeTabs.Trigger key={tab.name} name={tab.name} disabled={!!tab.page} listeners={{ tabPress: () => tab.page && router.navigate(tab.page) }}>
          <NativeTabs.Trigger.Icon sf={tab.sf as never} />
          <NativeTabs.Trigger.Label>{tab.label}</NativeTabs.Trigger.Label>
        </NativeTabs.Trigger>
      ))}
    </NativeTabs>
  );
}

/** Everywhere else: a floating translucent pill that mirrors the glass look. */
function PillTabLayout({ tabs }: { tabs: TabDef[] }) {
  const { c, font } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, PILL_MARGIN);
  const canBlur = Platform.OS === 'ios' || Platform.OS === 'android';
  const glassBg = c.isDark ? 'rgba(26,22,28,0.78)' : 'rgba(255,255,255,0.72)';

  return (
    <Tabs
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.textMuted,
        tabBarLabelStyle: { ...font('600'), fontSize: 10.5 },
        tabBarItemStyle: { paddingVertical: 6 },
        tabBarStyle: {
          position: 'absolute',
          // The navigator's base style uses start/end, which beat left/right in Yoga — so inset with the same props.
          start: PILL_MARGIN + 4,
          end: PILL_MARGIN + 4,
          bottom,
          height: PILL_HEIGHT,
          borderRadius: PILL_HEIGHT / 2,
          // The bar's own line is off: on Android it can show as a light line along the top.
          borderTopWidth: 0,
          borderColor: 'transparent',
          backgroundColor: 'transparent',
          overflow: 'visible',
          paddingBottom: 0,
          ...shadow.floating,
        },
        tabBarBackground: () => (
          <View style={[StyleSheet.absoluteFill, { borderRadius: PILL_HEIGHT / 2, overflow: 'hidden', borderWidth: 1, borderColor: c.isDark ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.9)' }]}>
            {canBlur ? <BlurView intensity={c.isDark ? 60 : 80} tint={c.isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
            <View style={[StyleSheet.absoluteFill, { backgroundColor: glassBg, ...(Platform.OS === 'web' ? ({ backdropFilter: 'blur(18px) saturate(160%)', WebkitBackdropFilter: 'blur(18px) saturate(160%)' } as object) : {}) }]} />
          </View>
        ),
      }}
    >
      {tabs.map((tab) => {
        const LucideIcon = tab.lucide;
        return (
          <Tabs.Screen
            key={tab.name}
            name={tab.name}
            listeners={{
              tabPress: (e) => {
                if (!tab.page) return;
                e.preventDefault();
                router.navigate(tab.page);
              },
            }}
            options={{
              title: tab.label,
              tabBarIcon: ({ color, focused }) => (
                <View style={{ width: 44, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? c.primarySoft : 'transparent' }}>
                  <LucideIcon size={21} color={String(color)} />
                </View>
              ),
            }}
          />
        );
      })}
    </Tabs>
  );
}

export default function TabLayout() {
  const tabs = useTabDefs();
  return NATIVE_TABS ? <NativeTabLayout tabs={tabs} /> : <PillTabLayout tabs={tabs} />;
}
