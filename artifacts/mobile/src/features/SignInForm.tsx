import { useSignIn, useSSO } from '@clerk/expo';
import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';
import { Button, Input, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';

WebBrowser.maybeCompleteAuthSession();

type Step = 'email' | 'password' | 'code' | 'deviceCode';
type ClerkFailure = { longMessage?: string; message?: string; errors?: { longMessage?: string; message?: string }[] };

/** The web platform's sign-in: an e-mailed code, a password, Google or Apple. No sign-up: the team is by invitation. */
export function SignInForm() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { signIn } = useSignIn();
  const { startSSOFlow } = useSSO();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void WebBrowser.warmUpAsync();
    return () => void WebBrowser.coolDownAsync();
  }, []);

  /** Runs one step: one at a time, with the provider's own message when it is refused. */
  const run = async (name: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(name);
    setError(null);
    try {
      await action();
    } catch (e) {
      const failure = e as ClerkFailure;
      const first = failure.errors?.[0] ?? failure;
      setError(first.longMessage ?? first.message ?? t('common.error'));
    } finally {
      setBusy(null);
    }
  };
  const must = async (call: Promise<{ error: unknown }>) => {
    const { error: failure } = await call;
    if (failure) throw failure;
  };
  /** Opens the session; the app then checks the member and moves on. */
  const finish = async () => {
    if (signIn.status !== 'complete') throw new Error(t('m.auth.incomplete'));
    await must(signIn.finalize());
  };

  const sendCode = () =>
    run('code', async () => {
      await must(signIn.emailCode.sendCode({ emailAddress: email.trim() }));
      setCode('');
      setStep('code');
    });
  const withPassword = () =>
    run('password', async () => {
      await must(signIn.password({ emailAddress: email.trim(), password }));
      if (signIn.status === 'needs_client_trust') {
        // A new phone: the provider asks for an e-mailed code as well.
        await must(signIn.mfa.sendEmailCode());
        setCode('');
        setStep('deviceCode');
        return;
      }
      await finish();
    });
  const verify = () =>
    run('verify', async () => {
      await must(step === 'deviceCode' ? signIn.mfa.verifyEmailCode({ code: code.trim() }) : signIn.emailCode.verifyCode({ code: code.trim() }));
      await finish();
    });
  const withProvider = (strategy: 'oauth_google' | 'oauth_apple') =>
    run(strategy, async () => {
      const { createdSessionId, setActive, authSessionResult } = await startSSOFlow({
        strategy,
        redirectUrl: AuthSession.makeRedirectUri({ scheme: 'bloomingagent', path: 'login' }),
      });
      if (createdSessionId && setActive) await setActive({ session: createdSessionId });
      else if (authSessionResult?.type === 'success') throw new Error(t('m.auth.incomplete'));
    });
  const startOver = () => {
    setStep('email');
    setCode('');
    setPassword('');
    setError(null);
    void signIn.reset();
  };

  const codeStep = step === 'code' || step === 'deviceCode';
  const ready = /\S+@\S+/.test(email);
  return (
    <View style={{ gap: 14 }}>
      {codeStep ? (
        <>
          <T muted>{t('m.auth.codeSent', { email: email.trim() })}</T>
          <Input value={code} onChangeText={setCode} placeholder={t('m.auth.code')} accessibilityLabel={t('m.auth.code')} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" autoFocus style={{ writingDirection: 'ltr' }} />
        </>
      ) : (
        <Input value={email} onChangeText={setEmail} placeholder={t('common.email')} accessibilityLabel={t('common.email')} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email" style={{ writingDirection: 'ltr' }} />
      )}
      {step === 'password' ? (
        <Input value={password} onChangeText={setPassword} placeholder={t('m.auth.password')} accessibilityLabel={t('m.auth.password')} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" autoComplete="current-password" style={{ writingDirection: 'ltr' }} />
      ) : null}
      {error ? (
        <T variant="small" color={c.danger} accessibilityRole="alert">
          {error}
        </T>
      ) : null}

      {codeStep ? (
        <>
          <Button title={t('login.signIn')} size="lg" fullWidth disabled={!code.trim() || !!busy} loading={busy === 'verify'} onPress={() => void verify()} />
          <Button title={t('m.auth.startOver')} variant="ghost" fullWidth disabled={!!busy} onPress={startOver} />
        </>
      ) : (
        <>
          {step === 'password' ? (
            <Button title={t('login.signIn')} size="lg" fullWidth disabled={!ready || !password || !!busy} loading={busy === 'password'} onPress={() => void withPassword()} />
          ) : (
            <Button title={t('m.auth.sendCode')} size="lg" fullWidth disabled={!ready || !!busy} loading={busy === 'code'} onPress={() => void sendCode()} />
          )}
          <Button
            title={t(step === 'password' ? 'm.auth.useCode' : 'm.auth.usePassword')}
            variant="ghost"
            fullWidth
            disabled={!!busy}
            onPress={() => {
              setError(null);
              setStep(step === 'password' ? 'email' : 'password');
            }}
          />
          <Button title={t('m.auth.google')} variant="outline" size="lg" fullWidth disabled={!!busy} loading={busy === 'oauth_google'} onPress={() => void withProvider('oauth_google')} />
          <Button title={t('m.auth.apple')} variant="outline" size="lg" fullWidth disabled={!!busy} loading={busy === 'oauth_apple'} onPress={() => void withProvider('oauth_apple')} />
        </>
      )}
    </View>
  );
}
