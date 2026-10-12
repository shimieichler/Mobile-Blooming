import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUnreadCounts } from '@/src/features/hooks';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { Avatar, IconButton, T } from './ui';

export function greetingKey(d = new Date()) {
  const h = d.getHours();
  if (h < 12) return 'dashboard.greet.morning';
  if (h < 18) return 'dashboard.greet.afternoon';
  return 'dashboard.greet.evening';
}

export function TabHeader({ title, subtitle, greeting, right }: { title?: string; subtitle?: string; greeting?: boolean; right?: React.ReactNode }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useMe();
  const { alerts } = useUnreadCounts();
  const firstName = user.name.split(' ')[0] ?? user.name;

  return (
    <View style={{ paddingTop: insets.top + 8, paddingHorizontal: spacing.lg, paddingBottom: 10, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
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
          badge={alerts}
          onPress={() => router.push('/alerts')}
        />
        <Pressable onPress={() => router.push('/settings')} accessibilityLabel={t('m.header.settings')} hitSlop={6}>
          <Avatar name={user.name} size={36} />
        </Pressable>
      </View>
    </View>
  );
}
