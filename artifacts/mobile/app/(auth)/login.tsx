import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollViewCompat } from '@/components/KeyboardAwareScrollViewCompat';
import { T } from '@/src/components/ui';
import { SignInForm } from '@/src/features/SignInForm';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, spacing } from '@/src/theme/tokens';

function LoginHero() {
  const { t } = useTranslation();
  const { lang, font, setLang, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        backgroundColor: colors.plum700,
        paddingTop: insets.top + 12,
        paddingHorizontal: spacing.xl,
        paddingBottom: 36,
        borderBottomLeftRadius: radius.sheet,
        borderBottomRightRadius: radius.sheet,
      }}
    >
      <View style={{ ...rtl.row, alignItems: 'center', justifyContent: 'space-between' }}>
        <T variant="label" color="rgba(255,255,255,0.75)">
          {t('login.eyebrow')}
        </T>
        <View style={{ ...rtl.row, backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.pill, padding: 3 }}>
          {(['en', 'yi'] as const).map((l) => {
            const active = l === lang;
            return (
              <Pressable
                key={l}
                onPress={() => void setLang(l)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={{
                  paddingHorizontal: 12,
                  height: 30,
                  borderRadius: radius.pill,
                  backgroundColor: active ? '#fff' : 'transparent',
                  justifyContent: 'center',
                }}
              >
                <T variant="small" color={active ? colors.plum700 : '#fff'} style={font('600')}>
                  {l === 'en' ? 'EN' : 'ייִדיש'}
                </T>
              </Pressable>
            );
          })}
        </View>
      </View>
      <T variant="display" color="#fff" style={{ marginTop: 28 }}>
        Blooming Agent
      </T>
      <T variant="body" color="rgba(255,255,255,0.82)" style={{ marginTop: 8 }}>
        {t('login.headline')}
      </T>
    </View>
  );
}

/** The same accounts as the web platform. */
export default function LoginScreen() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAwareScrollViewCompat contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} bottomOffset={24}>
        <LoginHero />
        <View style={{ padding: spacing.xl }}>
          <T variant="heading">{t('login.signIn')}</T>
          <T variant="small" muted style={{ marginTop: 4, marginBottom: 20 }}>
            {t('m.auth.body')}
          </T>
          <SignInForm />
          <T variant="caption" muted style={{ marginTop: 24 }}>
            {t('m.auth.invited')}
          </T>
        </View>
      </KeyboardAwareScrollViewCompat>
    </View>
  );
}
