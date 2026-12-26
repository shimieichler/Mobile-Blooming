import Constants from 'expo-constants';
import { ChevronRight, LogOut } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Button, Card, KV, Pill, Screen, SectionHeader, T } from '@/src/components/ui';
import type { Lang } from '@/src/i18n';
import { useAuth, useMe } from '@/src/store/auth';
import { useTheme, type ThemePref } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';


export default function SettingsScreen() {
  const { t } = useTranslation();
  const { c, lang, themePref, setThemePref, setLang, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const { user } = useMe();
  const { logout } = useAuth();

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

  const doLogout = () => confirm(t('m.settings.logoutConfirm'), undefined, t('shell.signOut'), () => void logout());

  const themes: ThemePref[] = ['system', 'light', 'dark'];
  const version = Constants.expoConfig?.version ?? '1.0.0';

  return (
    <Screen>
      <ScreenHeader title={t('m.settings.title')} />
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: 16, paddingBottom: insets.bottom + 40 }}>
        <Card>
          <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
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
          <View style={{ ...rtl.row, gap: 8 }}>
            {(['en', 'yi'] as Lang[]).map((l) => (
              <Pill key={l} label={t(`m.lang.${l}`)} selected={lang === l} onPress={() => void setLang(l)} />
            ))}
          </View>
        </View>

        <View>
          <SectionHeader title={t('m.settings.appearance')} style={{ paddingHorizontal: 0 }} />
          <View style={{ ...rtl.row, gap: 8 }}>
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
              <Pressable onPress={() => void Linking.openSettings()} style={{ ...rtl.row, alignItems: 'center', marginTop: 10 }}>
                <T variant="small" color={c.primary} style={{ flex: 1 }}>
                  {t('m.settings.openSystem')}
                </T>
                <ChevronRight size={16} color={c.primary} style={mirror} />
              </Pressable>
            ) : null}
          </Card>
        </View>

        <View>
          <SectionHeader title={t('m.settings.about')} style={{ paddingHorizontal: 0 }} />
          <Card>
            <KV label={t('m.settings.version')} value={version} />
            <KV label={t('m.settings.dataSource')} value={t('m.settings.envLive')} />
          </Card>
        </View>

        <Button title={t('shell.signOut')} variant="destructive" icon={<LogOut size={18} color="#fff" />} onPress={doLogout} style={{ borderRadius: radius.pill }} />
      </ScrollView>
    </Screen>
  );
}
