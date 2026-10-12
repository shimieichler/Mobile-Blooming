import { useRouter } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { IconButton, T } from './ui';

/** Header for pushed/modal screens: back (mirrored) or close, title, optional right slot. */
export function ScreenHeader({ title, subtitle, right, close, onBack, transparent }: { title?: string; subtitle?: string; right?: React.ReactNode; close?: boolean; onBack?: () => void; transparent?: boolean }) {
  const { t } = useTranslation();
  const { c, mirror } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const back = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  return (
    <View style={{ paddingTop: (close ? 8 : insets.top) + 4, paddingHorizontal: spacing.md, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: transparent ? 'transparent' : c.bg }}>
      <IconButton label={t('m.common.back')} icon={close ? <X size={22} color={c.text} /> : <ChevronLeft size={26} color={c.text} style={mirror} />} onPress={back} variant={transparent ? 'soft' : 'ghost'} />
      <View style={{ flex: 1 }}>
        {title ? (
          <T variant="heading" numberOfLines={1}>
            {title}
          </T>
        ) : null}
        {subtitle ? (
          <T variant="small" muted numberOfLines={1}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
    </View>
  );
}
