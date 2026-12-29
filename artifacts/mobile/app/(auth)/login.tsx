import { BlurTargetView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { Languages } from 'lucide-react-native';
import React, { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { Glass, type Behind } from '@/src/components/Glass';
import { T } from '@/src/components/ui';
import { SignInForm } from '@/src/features/SignInForm';
import { SIGN_IN_PHOTO, SIGN_IN_PHOTO_BLUR } from '@/src/features/signInPhoto';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

/** The top row's height, and the glass of its button. */
const ROW = 36;
const BUTTON_GLASS = 'rgba(255,255,255,0.3)';
/** The form keeps a phone's width on a wider screen, such as an open iPhone Duo. */
const FORM_WIDTH = 420;
/** The form's glass lets half of the photo through. */
const FORM_GLASS = { light: 'rgba(249,243,248,0.5)', dark: 'rgba(15,12,17,0.5)' };

/** The logo and the language, over the brand photo. */
function TopRow({ photo }: { photo: Behind }) {
  const { lang, font, setLang, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, height: ROW, alignItems: 'center', justifyContent: 'space-between' }}>
      <Image source={require('@/assets/images/logo-white.png')} style={{ width: 146, height: 34 }} contentFit="contain" accessibilityLabel="Blooming Realty" />
      <Pressable onPress={() => void setLang(lang === 'yi' ? 'en' : 'yi')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.94 : 1 }] })}>
        <Glass behind={photo} tint={BUTTON_GLASS} dark radius={ROW / 2} style={{ ...rtl.row, alignItems: 'center', gap: 6, height: ROW, paddingHorizontal: 12 }}>
          <View>
            <Languages size={16} color="#fff" />
          </View>
          <T variant="small" color="#fff" style={font('500')}>
            {lang === 'yi' ? 'English' : 'ייִדיש'}
          </T>
        </Glass>
      </Pressable>
    </View>
  );
}

/** The same accounts, and the same look, as the web platform's sign-in. */
export default function LoginScreen() {
  const { t } = useTranslation();
  const { c, font, lang } = useTheme();
  const insets = useSafeAreaInsets();
  const photo = useRef(null);
  // The same room above and below, so the form is in the middle of the page and never under the top row.
  const top = insets.top + 14;
  const room = Math.max(top + ROW + 16, insets.bottom + 24);
  // iPhone Duo puts its clock and buttons down one side, left or right.
  const left = insets.left + spacing.lg;
  const right = insets.right + spacing.lg;
  return (
    <View style={{ flex: 1, backgroundColor: colors.tooltip }}>
      <StatusBar style="light" />
      <BlurTargetView ref={photo} style={StyleSheet.absoluteFill}>
        <Image source={SIGN_IN_PHOTO} placeholder={{ uri: SIGN_IN_PHOTO_BLUR }} placeholderContentFit="cover" transition={200} priority="high" style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <LinearGradient colors={['rgba(43,17,41,0.55)', 'rgba(43,17,41,0.1)', 'rgba(43,17,41,0.25)']} locations={[0, 0.3, 1]} style={StyleSheet.absoluteFill} />
      </BlurTargetView>
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: room, paddingLeft: left, paddingRight: right }} bottomOffset={24} bounces={false}>
        <View style={{ position: 'absolute', top, left, right }}>
          <TopRow photo={photo} />
        </View>
        <Glass behind={photo} tint={c.isDark ? FORM_GLASS.dark : FORM_GLASS.light} dark={c.isDark} radius={radius.sheet} style={{ width: '100%', maxWidth: FORM_WIDTH, alignSelf: 'center', paddingTop: 24, paddingBottom: 12, paddingHorizontal: spacing.xl }}>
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
