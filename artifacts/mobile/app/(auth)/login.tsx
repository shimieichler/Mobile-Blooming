import { Image } from 'expo-image';
import { Languages } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { BrandHero, HERO_OVERLAP } from '@/src/components/BrandHero';
import { T } from '@/src/components/ui';
import { SignInForm } from '@/src/features/SignInForm';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

/** The logo, the language and the headline over the brand photo. */
function LoginHero() {
  const { t } = useTranslation();
  const { lang, font, setLang, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <BrandHero height={insets.top + 288}>
      <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: insets.top + 14, paddingHorizontal: spacing.xl, paddingBottom: HERO_OVERLAP + 22 }}>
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
    </BrandHero>
  );
}

/** The same accounts, and the same look, as the web platform's sign-in. */
export default function LoginScreen() {
  const { t } = useTranslation();
  const { c, font, lang } = useTheme();
  const insets = useSafeAreaInsets();
  const bg = c.isDark ? c.bg : colors.blush;
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }} bottomOffset={24} bounces={false}>
        <LoginHero />
        <View style={{ marginTop: -HERO_OVERLAP, paddingTop: 28, paddingHorizontal: spacing.xl, backgroundColor: bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }}>
          <T variant="label" muted>
            {t('login.signIn')}
          </T>
          <T style={[font('600'), { fontSize: 24, lineHeight: 32, marginTop: 6, letterSpacing: lang === 'yi' ? 0 : -0.6 }]}>{t('login.eyebrow')}</T>
          <T muted style={{ marginTop: 2, marginBottom: 22 }}>
            {t('login.subtitle')}
          </T>
          <SignInForm />
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}
