import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { request } from '@/src/api/live';
import { Card, KV, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

const BRAND = [colors.plum700, colors.plum600, colors.plum900, colors.plum50, colors.plum100];

/** The office's name and brand. The platform has no way to change them yet, on the web either. */
export function Company() {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const name = useQuery({ queryKey: ['me', 'org'], queryFn: async () => (await request<{ org: { name: string } }>('GET', '/me')).org.name });
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: 14 }}>
      <Card style={{ gap: 14 }}>
        <KV label={t('settings.companyName')} value={name.data} />
        <View style={{ height: 96, borderRadius: radius.image, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.tooltip }}>
          <Image source={require('@/assets/images/logo-white.png')} style={{ width: 170, height: 40 }} contentFit="contain" accessibilityLabel="Blooming Realty" />
        </View>
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
          {BRAND.map((x) => (
            <View key={x} style={{ ...rtl.row, alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 30, borderRadius: radius.pill, borderWidth: 1, borderColor: c.border }}>
              <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: x, borderWidth: 1, borderColor: c.border }} />
              <T variant="caption">{x}</T>
            </View>
          ))}
        </View>
      </Card>
      <T variant="small" muted>
        {t('m.system.readOnly')}
      </T>
    </ScrollView>
  );
}
