import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Languages, ShieldCheck } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { T } from '@/src/components/ui';
import { SignInForm } from '@/src/features/SignInForm';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

/** How far the form's sheet rises over the photo. */
const OVERLAP = 28;

/** The web sign-in's brand panel: the office sign under plum, the logo, the language and the headline. */
function LoginHero() {
  const { t } = useTranslation();
  const { lang, font, setLang, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ height: insets.top + 288, backgroundColor: colors.tooltip, overflow: 'hidden' }}>
      <Image source={require('@/assets/images/sign.png')} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" accessible={false} />
      <LinearGradient colors={['rgba(66,23,51,0.45)', 'rgba(66,23,51,0.7)', colors.plum900]} locations={[0, 0.45, 0.95]} style={StyleSheet.absoluteFill} />
      <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: insets.top + 14, paddingHorizontal: spacing.xl, paddingBottom: OVERLAP + 22 }}>
        <View style={{ ...rtl.row, alignItems: 'center', justifyContent: 'space-between' }}>
          <Image source={require('@/assets/images/logo-white.png')} style={{ width: 146, height: 34 }} contentFit="contain" accessibilityLabel="Blooming Realty" />
          <Pressable
            onPress={() => void setLang(lang === 'yi' ? 'en' : 'yi')}
            hitSlop={8}
            accessibilityRole="button"
            style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)', opacity: pressed ? 0.7 : 1 })}
          >
            <Languages size={16} color="#fff" />
            <T variant="small" color="#fff" style={font('500')}>
              {lang === 'yi' ? 'English' : 'ייִדיש'}
            </T>
          </Pressable>
        </View>
        <T color="#fff" style={[font('600'), { fontSize: 28, lineHeight: 34, letterSpacing: lang === 'yi' ? 0 : -0.7 }]}>
          {t('login.headline')}
        </T>
      </View>
    </View>
  );
}

/** The same accounts, and the same look, as the web platform's sign-in. */
export default function LoginScreen() {
  const { t } = useTranslation();
  const { c, font, lang, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const bg = c.isDark ? c.bg : colors.blush;
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <StatusBar style="light" />
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }} bottomOffset={24} bounces={false}>
        <LoginHero />
        <View style={{ marginTop: -OVERLAP, paddingTop: 28, paddingHorizontal: spacing.xl, backgroundColor: bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }}>
          <T variant="label" muted>
            {t('login.signIn')}
          </T>
          <T style={[font('600'), { fontSize: 24, lineHeight: 32, marginTop: 6, letterSpacing: lang === 'yi' ? 0 : -0.6 }]}>{t('login.eyebrow')}</T>
          <T muted style={{ marginTop: 2, marginBottom: 22 }}>
            {t('login.subtitle')}
          </T>
          <SignInForm />
          <View style={{ ...rtl.row, gap: 8, marginTop: 14 }}>
            <ShieldCheck size={15} color={c.textMuted} style={{ marginTop: 1 }} />
            <T variant="small" muted style={{ flex: 1 }}>
              {t('m.auth.invited')}
            </T>
          </View>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}
