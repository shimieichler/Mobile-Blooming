import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Card, Divider, EmptyState, ErrorState, ListSkeleton, Screen, SectionHeader, T } from '@/src/components/ui';
import type { NavItem } from '@/src/platform/api';
import { DataIcon } from '@/src/platform/DataIcon';
import { useShell } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

/** The platform's own settings pages that have a screen here; every list among them opens the general list screen. */
const OWN: Record<string, string> = { '/settings/company': '/system/company', '/settings/users': '/system/users', '/settings/score': '/system/score' };
const routeOf = (i: NavItem) => (i.soon ? undefined : (OWN[i.path] ?? (i.view ? '/list' + i.path : undefined)));

/** The office's settings, as the platform's own Settings menu lists them. The app's own settings are another page. */
export default function SystemSettingsScreen() {
  const { t } = useTranslation();
  const { c, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const shell = useShell();
  const sections = shell.data?.nav.settings?.sections ?? [];
  const row = (i: NavItem) => {
    const route = routeOf(i);
    return (
      <Pressable key={i.key} disabled={!route} onPress={() => router.push(route as never)} accessibilityRole="button" accessibilityLabel={i.label} accessibilityState={{ disabled: !route }} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 56, opacity: !route ? 0.5 : pressed ? 0.6 : 1 })}>
        <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft }}>
          <DataIcon name={i.icon} size={19} color={c.primary} />
        </View>
        <T variant="bodyStrong" style={{ flex: 1 }}>
          {i.label}
        </T>
        {route ? <ChevronRight size={18} color={c.textMuted} style={mirror} /> : <T variant="small" muted>{t('nav.soon')}</T>}
      </Pressable>
    );
  };
  return (
    <Screen>
      <ScreenHeader title={t('m.system.title')} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + 32 }}>
        <T muted style={{ paddingTop: 6 }}>
          {t('m.system.hint')}
        </T>
        {shell.isError && !shell.data ? <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void shell.refetch()} /> : null}
        {shell.isLoading ? <ListSkeleton rows={3} /> : null}
        {shell.data && !sections.length ? <EmptyState title={t('m.list.empty')} /> : null}
        {sections.map((s) => (
          <View key={s.key}>
            <SectionHeader title={s.label} style={{ paddingHorizontal: 0 }} />
            <Card style={{ paddingVertical: 6 }}>
              {s.items.map((i, n) => (
                <View key={i.key}>
                  {n ? <Divider /> : null}
                  {row(i)}
                </View>
              ))}
            </Card>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
