import { Eye, EyeOff } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View, type TextInput } from 'react-native';
import { sendPasswordLink, SignInError } from '@/src/api/signIn';
import { Button, Input, T } from '@/src/components/ui';
import { useAuth } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';

/** The refusals the platform's sign-in has a sentence for; anything else is the general one. */
const SAID = ['invalid_credentials', 'too_many_tries', 'not_configured', 'network'];

/** The web platform's sign-in: work e-mail and password. No sign-up: the team is by invitation. */
export function SignInForm() {
  const { t } = useTranslation();
  const { c, font } = useTheme();
  const { signIn } = useAuth();
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [focus, setFocus] = useState<'email' | 'password' | null>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);

  const submit = async () => {
    if (busy) return;
    if (!/\S+@\S+/.test(email)) return emailRef.current?.focus();
    if (!forgot && !password) return passwordRef.current?.focus();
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

  /** The label above a field, and the plum ring of the one being typed in. */
  const label = (text: string) => <T style={[font('500'), { fontSize: 14 }]}>{text}</T>;
  const ring = (of: typeof focus) => ({ minHeight: 48, borderColor: focus === of ? c.primary : c.border });

  return (
    <View style={{ gap: 18 }}>
      {sent ? (
        <T accessibilityRole="alert">{t('m.auth.linkSent')}</T>
      ) : (
        <>
          {forgot ? <T muted>{t('m.auth.forgotBody')}</T> : null}
          <View style={{ gap: 8 }}>
            {label(t('common.email'))}
            <Input
              ref={emailRef}
              value={email}
              onChangeText={setEmail}
              accessibilityLabel={t('common.email')}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="username"
              autoComplete="email"
              returnKeyType={forgot ? 'send' : 'next'}
              submitBehavior={forgot ? 'blurAndSubmit' : 'submit'}
              onSubmitEditing={() => (forgot ? void submit() : passwordRef.current?.focus())}
              onFocus={() => setFocus('email')}
              onBlur={() => setFocus(null)}
              containerStyle={ring('email')}
              style={{ writingDirection: 'ltr' }}
            />
          </View>
          {forgot ? null : (
            <View style={{ gap: 8 }}>
              {label(t('m.auth.password'))}
              <Input
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                accessibilityLabel={t('m.auth.password')}
                secureTextEntry={!shown}
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="password"
                autoComplete="current-password"
                returnKeyType="go"
                onSubmitEditing={() => void submit()}
                onFocus={() => setFocus('password')}
                onBlur={() => setFocus(null)}
                containerStyle={ring('password')}
                style={{ writingDirection: 'ltr' }}
                trailing={
                  <Pressable onPress={() => setShown(!shown)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t(shown ? 'm.auth.hidePassword' : 'm.auth.showPassword')}>
                    {shown ? <EyeOff size={20} color={c.text} /> : <Eye size={20} color={c.text} />}
                  </Pressable>
                }
              />
            </View>
          )}
          {error ? (
            <T variant="small" color={c.danger} accessibilityRole="alert">
              {error}
            </T>
          ) : null}
          <Button title={t(forgot ? 'm.auth.sendLink' : 'login.signIn')} variant="secondary" size="lg" fullWidth disabled={busy} loading={busy} onPress={() => void submit()} style={{ borderWidth: 1, borderColor: c.primary }} />
        </>
      )}
      <Button title={t(forgot ? 'm.auth.backToSignIn' : 'm.auth.forgot')} variant="ghost" fullWidth disabled={busy} onPress={() => turn(!forgot)} />
    </View>
  );
}
