import { useRouter } from 'expo-router';
import { Bell, Menu, Settings } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { ModuleDrawer } from './ModuleDrawer';
import { IconButton, T } from './ui';

/** Two buttons' width. Both sides take it whatever they hold, so the title is always in the middle of the screen. */
const SIDE = 88;

export function TabHeader({ title, subtitle, right }: { title?: string; subtitle?: string; right?: React.ReactNode }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: spacing.md, paddingBottom: 10, backgroundColor: c.bg }}>
      <View style={{ ...rtl.row, alignItems: 'center', gap: 4 }}>
        <View style={{ ...rtl.row, width: SIDE }}>
          <IconButton size={38} variant="soft" label={t('m.header.alerts')} icon={<Bell size={20} color={c.text} />} onPress={() => router.push('/alerts')} />
          {right}
        </View>
        <View style={{ flex: 1 }}>
          {subtitle ? (
            <T variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>
              {subtitle}
            </T>
          ) : null}
          <T variant="title" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} accessibilityRole="header" style={{ textAlign: 'center' }}>
            {title}
          </T>
        </View>
        <View style={{ ...rtl.row, width: SIDE, justifyContent: 'flex-end' }}>
          <IconButton size={38} variant="soft" label={t('m.header.settings')} icon={<Settings size={20} color={c.text} />} onPress={() => router.push('/settings')} />
          <IconButton size={38} variant="soft" label={t('m.menu.title')} icon={<Menu size={20} color={c.text} />} onPress={() => setMenuOpen(true)} />
        </View>
      </View>
      <ModuleDrawer visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </View>
  );
}
