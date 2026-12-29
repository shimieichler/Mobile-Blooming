import { GlassView } from 'expo-glass-effect';
import { useRouter, useSegments, type Href } from 'expo-router';
import { useVerticalBarEdgeIOS } from 'expo-status-bar';
import { SymbolView } from 'expo-symbols';
import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabDefs } from '@/src/features/tabDefs';
import { useTheme } from '@/src/theme/ThemeProvider';

/** Apple's own side bar, as measured in its iPhone Duo pictures, so this one is in the same place. */
const WIDTH = 46;
const ITEM = 47;
const PAD = 4;
const EDGE = 22;
/** What it takes from the side of the screen it is on. */
export const SIDE_TABS = WIDTH + EDGE;

/** Whether the tabs, with the Assistant among them, are on the screen: on the tab pages, and on every page where iPhone Duo has them down its side. */
export function useTabsShown(): boolean {
  const edge = useVerticalBarEdgeIOS();
  const segments = useSegments() as string[];
  return !!edge || segments[0] === '(tabs)';
}

/**
 * iPhone Duo, closed or sideways: the system puts the tabs bar down the side, where it takes no room from the page.
 * It belongs to the tab pages only, so the full pages over them (Settings, a list, a contact) get the same bar from here.
 * Everywhere else there is no side bar, and this draws nothing.
 */
export function SideTabs() {
  const edge = useVerticalBarEdgeIOS();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const tabs = useTabDefs();
  const segments = useSegments() as string[];
  const onTabs = segments[0] === '(tabs)';
  const here = onTabs ? (segments[1] ?? 'index') : null;
  // The tab the full page was opened over.
  const [under, setUnder] = useState('index');
  useEffect(() => {
    if (here) setUnder(here);
  }, [here]);

  if (!edge || onTabs) return null;
  const chosen = tabs.find((tab) => tab.page === `/${segments[0]}`)?.name ?? under;
  // Two apps side by side: the left one has its bar on the left.
  const side = insets.left > insets.right ? { left: EDGE } : { right: EDGE };
  return (
    <GlassView glassEffectStyle="regular" colorScheme={c.isDark ? 'dark' : 'light'} style={{ position: 'absolute', bottom: EDGE, ...side, width: WIDTH, padding: PAD, borderRadius: WIDTH / 2 }}>
      <View accessibilityRole="tablist">
        {tabs.map((tab) => {
          const selected = tab.name === chosen;
          const open = () => {
            if (!tab.page) router.dismissTo((tab.name === 'index' ? '/' : `/${tab.name}`) as Href);
            else if (!selected) router.navigate(tab.page);
          };
          return (
            <Pressable key={tab.name} onPress={open} accessibilityRole="tab" accessibilityLabel={tab.label} accessibilityState={{ selected }} style={{ height: ITEM, borderRadius: WIDTH / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? c.primarySoft : 'transparent' }}>
              <SymbolView name={(selected ? tab.sf.selected : tab.sf.default) as never} size={24} tintColor={selected ? c.primary : c.textMuted} fallback={<tab.lucide size={22} color={selected ? c.primary : c.textMuted} />} />
            </Pressable>
          );
        })}
      </View>
    </GlassView>
  );
}
