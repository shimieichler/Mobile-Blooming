import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Languages, Moon, Sun } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Glass } from '@/src/components/Glass';
import { T } from '@/src/components/ui';
import { SignInForm } from '@/src/features/SignInForm';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

/** The top row's height, and the glass of its buttons. */
const ROW = 36;
const BUTTON_GLASS = 'rgba(255,255,255,0.3)';
/** The form's glass lets half of the photo through. */
const FORM_GLASS = { light: 'rgba(249,243,248,0.5)', dark: 'rgba(15,12,17,0.5)' };

/** The logo, light or dark, and the language, over the brand photo. */
function TopRow() {
  const { t } = useTranslation();
  const { c, lang, font, setLang, setThemePref, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, height: ROW, alignItems: 'center', justifyContent: 'space-between' }}>
      <Image source={require('@/assets/images/logo-white.png')} style={{ width: 146, height: 34 }} contentFit="contain" accessibilityLabel="Blooming Realty" />
      <View style={{ ...rtl.row, alignItems: 'center', gap: 8 }}>
        <Pressable
          onPress={() => void setThemePref(c.isDark ? 'light' : 'dark')}
          hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
          accessibilityRole="switch"
          accessibilityLabel={t('shell.darkMode')}
          accessibilityState={{ checked: c.isDark }}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}
        >
          <Glass tint={BUTTON_GLASS} dark radius={ROW / 2} style={{ width: ROW, height: ROW, alignItems: 'center', justifyContent: 'center' }}>
            <View>{c.isDark ? <Sun size={17} color="#fff" /> : <Moon size={17} color="#fff" />}</View>
          </Glass>
        </Pressable>
        <Pressable onPress={() => void setLang(lang === 'yi' ? 'en' : 'yi')} hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }} accessibilityRole="button" style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
          <Glass tint={BUTTON_GLASS} dark radius={ROW / 2} style={{ ...rtl.row, alignItems: 'center', gap: 6, height: ROW, paddingHorizontal: 12 }}>
            <View>
              <Languages size={16} color="#fff" />
            </View>
            <T variant="small" color="#fff" style={font('500')}>
              {lang === 'yi' ? 'English' : 'ייִדיש'}
            </T>
          </Glass>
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
  // The same room above and below, so the form is in the middle of the page and never under the top row.
  const top = insets.top + 14;
  const room = Math.max(top + ROW + 16, insets.bottom + 24);
  return (
    <View style={{ flex: 1, backgroundColor: colors.tooltip }}>
      <StatusBar style="light" />
      <Image source={require('@/assets/images/signin.jpg')} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
      <LinearGradient colors={['rgba(43,17,41,0.55)', 'rgba(43,17,41,0.1)', 'rgba(43,17,41,0.25)']} locations={[0, 0.3, 1]} style={StyleSheet.absoluteFill} />
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: room, paddingHorizontal: spacing.lg }} bottomOffset={24} bounces={false}>
        <View style={{ position: 'absolute', top, left: spacing.lg, right: spacing.lg }}>
          <TopRow />
        </View>
        <Glass tint={c.isDark ? FORM_GLASS.dark : FORM_GLASS.light} dark={c.isDark} radius={radius.sheet} style={{ paddingTop: 24, paddingBottom: 12, paddingHorizontal: spacing.xl }}>
          <T variant="label" color={c.text}>
            {t('login.signIn')}
          </T>
          <T style={[font('600'), { fontSize: 24, lineHeight: 32, marginTop: 6, letterSpacing: lang === 'yi' ? 0 : -0.6 }]}>{t('login.eyebrow')}</T>
          <T style={{ marginTop: 2, marginBottom: 22 }}>{t('login.subtitle')}</T>
          <SignInForm />
        </Glass>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}
