import { reloadAppAsync } from 'expo';
import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, LogOut, RotateCcw } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { USE_MOCK, api } from '@/src/api';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Button, Card, KV, Pill, Screen, SectionHeader, T, useToast } from '@/src/components/ui';
import { useRtlRestart } from '@/src/features/useRtlRestart';
import type { Lang } from '@/src/i18n';
import { useAuth, useMe } from '@/src/store/auth';
import { isRTLLang } from '@/src/i18n';
import { useTheme, type ThemePref } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';


export default function SettingsScreen() {
  const { t } = useTranslation();
  const { c, lang, isRTL, themePref, setThemePref, mirror } = useTheme();
  const rtlPending = Platform.OS !== 'web' && isRTLLang(lang) !== isRTL;
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const qc = useQueryClient();
  const { user, settings } = useMe();
  const { logout, refreshMe } = useAuth();
  const switchLang = useRtlRestart();
  const [resetting, setResetting] = useState(false);

  const confirm = (title: string, body: string | undefined, okLabel: string, onOk: () => void, destructive = true) => {
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(body ? `${title}\n\n${body}` : title)) onOk();
      return;
    }
    Alert.alert(title, body, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: okLabel, style: destructive ? 'destructive' : 'default', onPress: onOk },
    ]);
  };

  const resetDemo = () =>
    confirm(t('settings.resetConfirm'), t('settings.resetBody'), t('common.reset'), async () => {
      setResetting(true);
      try {
        await api.resetDemo();
        qc.clear();
        await refreshMe();
        toast.show(t('settings.resetDone'), 'success');
      } catch {
        toast.show(t('common.error'), 'error');
      } finally {
        setResetting(false);
      }
    });

  const doLogout = () => confirm(t('m.settings.logoutConfirm'), undefined, t('shell.signOut'), () => void logout());

  const themes: ThemePref[] = ['system', 'light', 'dark'];
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen>
      <ScreenHeader title={t('m.settings.title')} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: 16, paddingBottom: insets.bottom + 40 }}>
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={user.name} size={52} />
            <View style={{ flex: 1 }}>
              <T variant="caption" muted>
                {t('m.settings.signedInAs')}
              </T>
              <T variant="bodyStrong">{user.name}</T>
              <T variant="small" muted>
                {user.email}
              </T>
            </View>
          </View>
        </Card>

        <View>
          <SectionHeader title={t('m.settings.language')} style={{ paddingHorizontal: 0 }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['en', 'yi'] as Lang[]).map((l) => (
              <Pill key={l} label={t(`m.lang.${l}`)} selected={lang === l} onPress={() => void switchLang(l)} />
            ))}
          </View>
          {rtlPending ? (
            <View style={{ marginTop: 10, padding: 12, borderRadius: radius.card, backgroundColor: c.warningSoft, gap: 8 }}>
              <T variant="bodyStrong">{t('m.settings.rtlTitle')}</T>
              <T variant="small">{t('m.settings.rtlBody')}</T>
              <Button title={t('m.settings.restartNow')} size="sm" onPress={() => void reloadAppAsync().catch(() => toast.show(t('m.settings.rtlBody'), 'hint'))} />
            </View>
          ) : Platform.OS !== 'web' ? (
            <T variant="caption" muted style={{ marginTop: 8 }}>
              {t('m.settings.rtlBody')}
            </T>
          ) : null}
        </View>

        <View>
          <SectionHeader title={t('m.settings.appearance')} style={{ paddingHorizontal: 0 }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {themes.map((p) => (
              <Pill key={p} label={t(`m.settings.${p}`)} selected={themePref === p} onPress={() => void setThemePref(p)} />
            ))}
          </View>
        </View>

        <View>
          <SectionHeader title={t('m.settings.notifications')} style={{ paddingHorizontal: 0 }} />
          <Card>
            <T variant="small" muted>
              {t('m.settings.notifPhase')}
            </T>
            {Platform.OS !== 'web' ? (
              <Pressable onPress={() => void Linking.openSettings()} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 10 }}>
                <T variant="small" color={c.primary} style={{ flex: 1 }}>
                  {t('m.settings.openSystem')}
                </T>
                <ChevronRight size={16} color={c.primary} style={mirror} />
              </Pressable>
            ) : null}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('settings.recording')} style={{ paddingHorizontal: 0 }} />
          <Card>
            <KV label={t('settings.recording')} value={settings.communication.recording ? t('m.settings.recordingOn') : t('m.settings.recordingOff')} />
            <T variant="caption" muted style={{ marginTop: 6 }}>
              {t('m.settings.recordingBody')}
            </T>
          </Card>
        </View>

        <View>
          <SectionHeader title={t('m.settings.about')} style={{ paddingHorizontal: 0 }} />
          <Card>
            <KV label={t('m.settings.version')} value={version} />
            <KV label={t('m.settings.dataSource')} value={USE_MOCK ? t('m.settings.envMock') : t('m.settings.envLive')} />
            <KV label={settings.companyName} value={settings.webUrl.replace(/^https?:\/\//, '')} onPress={() => void Linking.openURL(settings.webUrl)} />
          </Card>
        </View>

        {USE_MOCK ? (
          <Card style={{ borderWidth: 1, borderColor: c.border }}>
            <T variant="bodyStrong">{t('settings.resetTitle')}</T>
            <T variant="small" muted style={{ marginTop: 4, marginBottom: 12 }}>
              {t('settings.resetBody')}
            </T>
            <Button title={t('settings.reset')} variant="outline" icon={<RotateCcw size={16} color={c.text} />} loading={resetting} onPress={resetDemo} />
          </Card>
        ) : null}

        <Button title={t('shell.signOut')} variant="destructive" icon={<LogOut size={18} color="#fff" />} onPress={doLogout} style={{ borderRadius: radius.pill }} />
      </ScrollView>
    </Screen>
  );
}
