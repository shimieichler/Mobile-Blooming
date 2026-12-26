import { useRouter } from 'expo-router';
import { Bell, Menu, Settings } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { ModuleDrawer } from './ModuleDrawer';
import { IconButton, T } from './ui';

export function greetingKey(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return 'dashboard.greet.morning';
  if (h < 18) return 'dashboard.greet.afternoon';
  return 'dashboard.greet.evening';
}

export function TabHeader({ title, subtitle, greeting, right }: { title?: string; subtitle?: string; greeting?: boolean; right?: React.ReactNode }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useMe();
  const [menuOpen, setMenuOpen] = useState(false);
  const firstName = user.name.split(' ')[0] ?? user.name;

  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: spacing.lg, paddingBottom: 10, backgroundColor: c.bg }}>
      <View style={{ ...rtl.row, alignItems: 'center', gap: 4 }}>
        <View style={{ flex: 1 }}>
          {greeting ? (
            <>
              <T variant="small" muted>
                {t(greetingKey(), { name: firstName })}
              </T>
              <T variant="title">{title}</T>
            </>
          ) : (
            <>
              <T variant="title">{title}</T>
              {subtitle ? (
                <T variant="small" muted>
                  {subtitle}
                </T>
              ) : null}
            </>
          )}
        </View>
        {right}
        <IconButton
          label={t('m.header.alerts')}
          icon={<Bell size={24} color={c.text} />}
          onPress={() => router.push('/alerts')}
        />
        <IconButton label={t('m.header.settings')} icon={<Settings size={24} color={c.text} />} onPress={() => router.push('/settings')} />
        <IconButton label={t('m.menu.title')} icon={<Menu size={24} color={c.text} />} onPress={() => setMenuOpen(true)} />
      </View>
      <ModuleDrawer visible={menuOpen} onClose={() => setMenuOpen(false)} />
    </View>
  );
}
