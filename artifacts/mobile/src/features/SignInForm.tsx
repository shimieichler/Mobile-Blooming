import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { sendPasswordLink, SignInError } from '@/src/api/signIn';
import { Button, Input, T } from '@/src/components/ui';
import { useAuth } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';

/** The refusals the platform's sign-in has a sentence for; anything else is the general one. */
const SAID = ['invalid_credentials', 'too_many_tries', 'not_configured', 'network'];

/** The web platform's sign-in: work e-mail and password. No sign-up: the team is by invitation. */
export function SignInForm() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { signIn } = useAuth();
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = /\S+@\S+/.test(email) && (forgot || !!password);
  const submit = async () => {
    if (busy || !ready) return;
    setBusy(true);
    setError(null);
    try {
      if (forgot) {
        await sendPasswordLink(email.trim());
        setSent(true);
      } else await signIn(email.trim(), password);
    } catch (e) {
      const code = e instanceof SignInError ? e.code : '';
      setError(t(SAID.includes(code) ? `m.auth.errors.${code}` : 'common.error'));
    } finally {
      setBusy(false);
    }
  };
  const turn = (to: boolean) => {
    setForgot(to);
    setSent(false);
    setError(null);
  };

  return (
    <View style={{ gap: 14 }}>
      {sent ? (
        <T accessibilityRole="alert">{t('m.auth.linkSent')}</T>
      ) : (
        <>
          {forgot ? <T muted>{t('m.auth.forgotBody')}</T> : null}
          <Input value={email} onChangeText={setEmail} placeholder={t('common.email')} accessibilityLabel={t('common.email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="username" autoComplete="email" style={{ writingDirection: 'ltr' }} />
          {forgot ? null : (
            <Input value={password} onChangeText={setPassword} placeholder={t('m.auth.password')} accessibilityLabel={t('m.auth.password')} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" style={{ writingDirection: 'ltr' }} />
          )}
          {error ? (
            <T variant="small" color={c.danger} accessibilityRole="alert">
              {error}
            </T>
          ) : null}
          <Button title={t(forgot ? 'm.auth.sendLink' : 'login.signIn')} size="lg" fullWidth disabled={!ready || busy} loading={busy} onPress={() => void submit()} />
        </>
      )}
      <Button title={t(forgot ? 'm.auth.backToSignIn' : 'm.auth.forgot')} variant="ghost" fullWidth disabled={busy} onPress={() => turn(!forgot)} />
    </View>
  );
}
