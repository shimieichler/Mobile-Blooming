import { LogOut, RotateCcw } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Button, Card, Screen, T, useToast } from '@/src/components/ui';
import { useAuth, type AccessProblem } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

/** Signed in, but not let in: not on the team, in several organisations, or the platform did not answer. */
export function AccessScreen({ problem }: { problem: AccessProblem }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const { logout, refreshMe } = useAuth();
  const toast = useToast();
  const [leaving, setLeaving] = useState(false);

  const leave = async () => {
    setLeaving(true);
    try {
      await logout();
    } catch {
      toast.show(t('common.error'), 'error');
      setLeaving(false);
    }
  };

  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', padding: spacing.xl }}>
        <Card>
          <T variant="heading">{t(`m.auth.${problem}.title`)}</T>
          <T muted style={{ marginTop: 8, marginBottom: 20 }}>
            {t(`m.auth.${problem}.body`)}
          </T>
          <View style={{ gap: 10 }}>
            {problem === 'error' ? <Button title={t('common.retry')} variant="outline" fullWidth icon={<RotateCcw size={16} color={c.text} />} onPress={() => void refreshMe()} /> : null}
            <Button title={t('m.auth.switchAccount')} fullWidth loading={leaving} icon={<LogOut size={16} color={c.onPrimary} />} onPress={() => void leave()} />
          </View>
        </Card>
      </View>
    </Screen>
  );
}
