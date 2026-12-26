/** The team's people, and a new password for one of them. The platform decides who may see or change this. */
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { action, HttpError } from '@/src/api/live';
import { Avatar, Button, Card, EmptyState, ErrorState, Input, ListSkeleton, T, useToast } from '@/src/components/ui';
import { FormModal } from '@/src/platform/FormModal';
import { useRefusalWords } from '@/src/platform/writes';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

type Member = { id: string; name: string | null; email: string; roles: string[]; hasPassword: boolean };

export function Users() {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useMe();
  const [picked, setPicked] = useState<Member | null>(null);
  const q = useQuery({ queryKey: ['rows', lang, 'members'], queryFn: () => action<{ members: Member[]; passwordMinLength: number }>('list_members', {}), retry: false });
  if (!q.data) {
    if (q.isLoading) return <ListSkeleton />;
    return q.error instanceof HttpError && q.error.status === 403 ? <EmptyState title={t('m.system.adminsOnly')} /> : <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} />;
  }
  return (
    <>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: insets.bottom + 32, gap: 10 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={c.primary} />}>
        {q.data.members.map((m) => (
          <Card key={m.id} style={{ gap: 12 }}>
            <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
              <Avatar name={m.name ?? m.email} />
              <View style={{ flex: 1 }}>
                <T variant="bodyStrong">{(m.name ?? m.email) + (m.id === user.id ? ` · ${t('common.you')}` : '')}</T>
                {m.name ? (
                  <T variant="small" muted>
                    {m.email}
                  </T>
                ) : null}
                <T variant="small" muted>
                  {[...m.roles, t(m.hasPassword ? 'm.system.hasPassword' : 'm.system.noPassword')].join(' · ')}
                </T>
              </View>
            </View>
            <Button title={t('m.system.setPassword')} variant="secondary" size="sm" onPress={() => setPicked(m)} />
          </Card>
        ))}
      </ScrollView>
      {picked ? <SetPassword key={picked.id} member={picked} min={q.data.passwordMinLength} onClose={() => setPicked(null)} /> : null}
    </>
  );
}

function SetPassword({ member, min, onClose }: { member: Member; min: number; onClose: () => void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const words = useRefusalWords();
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = member.name ?? member.email;
  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await action('set_member_password', { memberId: member.id, password });
      onClose();
      toast.show(t('m.system.passwordSaved', { name }), 'success');
      // My own new password signs this phone out too: the next answer says so.
      void qc.invalidateQueries();
    } catch (e) {
      setError(words(e));
    } finally {
      setSaving(false);
    }
  };
  const confirm = () => {
    const title = t('m.system.passwordTitle', { name });
    const body = t('m.system.passwordBody');
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(`${title}\n\n${body}`)) void save();
      return;
    }
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('m.system.setPassword'), onPress: () => void save() },
    ]);
  };
  return (
    <FormModal visible title={t('m.system.passwordTitle', { name })} hint={t('m.system.passwordBody')} error={error} saving={saving} disabled={password.length < min} onSave={confirm} onClose={onClose}>
      <Input
        value={password}
        onChangeText={setPassword}
        secureTextEntry={!shown}
        placeholder={t('m.system.newPassword')}
        accessibilityLabel={t('m.system.newPassword')}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="new-password"
        textContentType="newPassword"
        style={{ writingDirection: 'ltr' }}
        trailing={
          <Pressable onPress={() => setShown(!shown)} hitSlop={12} accessibilityRole="button" accessibilityLabel={t(shown ? 'm.auth.hidePassword' : 'm.auth.showPassword')}>
            {shown ? <EyeOff size={20} color={c.text} /> : <Eye size={20} color={c.text} />}
          </Pressable>
        }
      />
      <T variant="small" muted>
        {t('m.system.passwordHint', { n: min })}
      </T>
    </FormModal>
  );
}
