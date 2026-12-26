import { Image } from 'expo-image';
import { Languages, Moon, Sun } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { BrandHero } from '@/src/components/BrandHero';
import { T } from '@/src/components/ui';
import { SignInForm } from '@/src/features/SignInForm';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

/** The logo, light or dark, and the language, over the brand photo. */
function TopRow() {
  const { t } = useTranslation();
  const { c, lang, font, setLang, setThemePref, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, alignItems: 'center', justifyContent: 'space-between' }}>
      <Image source={require('@/assets/images/logo-white.png')} style={{ width: 146, height: 34 }} contentFit="contain" accessibilityLabel="Blooming Realty" />
      <View style={{ ...rtl.row, alignItems: 'center', gap: 8 }}>
        <Pressable
          onPress={() => void setThemePref(c.isDark ? 'light' : 'dark')}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          accessibilityRole="switch"
          accessibilityLabel={t('shell.darkMode')}
          accessibilityState={{ checked: c.isDark }}
          style={({ pressed }) => ({ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)', opacity: pressed ? 0.7 : 1 })}
        >
          {c.isDark ? <Sun size={17} color="#fff" /> : <Moon size={17} color="#fff" />}
        </Pressable>
        <Pressable
          onPress={() => void setLang(lang === 'yi' ? 'en' : 'yi')}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
          accessibilityRole="button"
          style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)', opacity: pressed ? 0.7 : 1 })}
        >
          <Languages size={16} color="#fff" />
          <T variant="small" color="#fff" style={font('500')}>
            {lang === 'yi' ? 'English' : 'ייִדיש'}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/** The same accounts, and the same look, as the web platform's sign-in. */
export default function LoginScreen() {
  const { t } = useTranslation();
  const { c, font, lang } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <BrandHero>
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', gap: 32, paddingTop: insets.top + 14, paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + 24 }} bottomOffset={24} bounces={false}>
        <TopRow />
        <View style={{ paddingTop: 24, paddingBottom: 12, paddingHorizontal: spacing.xl, backgroundColor: c.isDark ? c.bg : colors.blush, borderRadius: radius.sheet }}>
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
    </BrandHero>
  );
}
