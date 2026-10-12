import { useRouter } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

export default function NotFoundScreen() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const router = useRouter();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: 12, backgroundColor: c.bg }}>
      <T variant="heading">{t('m.alerts.unknownLink')}</T>
      <Button title={t('m.today.title')} onPress={() => router.replace('/(tabs)')} />
    </View>
  );
}
