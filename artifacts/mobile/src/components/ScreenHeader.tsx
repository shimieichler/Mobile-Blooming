import { useRouter } from 'expo-router';
import { ChevronLeft, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { IconButton, T } from './ui';

/** The back button's width: the least each side takes. */
const SIDE = 44;

/** Header for pushed/modal screens: back (mirrored) or close, title, optional right slot. */
export function ScreenHeader({ title, subtitle, right, close, onBack, transparent }: { title?: string; subtitle?: string; right?: React.ReactNode; close?: boolean; onBack?: () => void; transparent?: boolean }) {
  const { t } = useTranslation();
  const { c, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [rightWidth, setRightWidth] = useState(0);
  // Both sides are exactly as wide as the wider one, so the title is always in the middle of the screen.
  const side = Math.max(SIDE, rightWidth);
  const back = () => {
    if (onBack) return onBack();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };
  return (
    <View style={{ paddingTop: (close ? 8 : insets.top) + 4, paddingHorizontal: spacing.md, paddingBottom: 8, ...rtl.row, alignItems: 'center', gap: 6, backgroundColor: transparent ? 'transparent' : c.bg }}>
      <View style={{ width: side, ...rtl.row }}>
        <IconButton label={t('m.common.back')} icon={close ? <X size={22} color={c.text} /> : <ChevronLeft size={26} color={c.text} style={mirror} />} onPress={back} variant={transparent ? 'soft' : 'ghost'} />
      </View>
      <View style={{ flex: 1 }}>
        {title ? (
          <T variant="heading" numberOfLines={1} accessibilityRole="header" style={{ textAlign: 'center' }}>
            {title}
          </T>
        ) : null}
        {subtitle ? (
          <T variant="small" muted numberOfLines={1} style={{ textAlign: 'center' }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      <View style={{ width: side, ...rtl.row, justifyContent: 'flex-end' }}>
        <View onLayout={(e) => setRightWidth(Math.ceil(e.nativeEvent.layout.width))} style={{ ...rtl.row, flexShrink: 0, alignItems: 'center', gap: 6 }}>
          {right}
        </View>
      </View>
    </View>
  );
}
