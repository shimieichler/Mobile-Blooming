import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Bell, ChevronLeft, Info, Languages, LogOut, Palette } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandHero, HERO_OVERLAP } from '@/src/components/BrandHero';
import { Avatar, Button, Card, Divider, IconButton, T } from '@/src/components/ui';
import type { Lang } from '@/src/i18n';
import { useAuth, useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, raisedPill, raisedPillDark, raisedRed, spacing } from '@/src/theme/tokens';

/** Whether this person wants push notifications on this phone. Nothing sends them yet; the sender must check this. */
const PUSH_KEY = 'br.push';

type Icon = React.ComponentType<{ size: number; color: string }>;

/** A setting: its icon in a soft plum circle, its name, and its value or action at the end. */
function SettingRow({ icon: RowIcon, label, end }: { icon: Icon; label: string; end?: React.ReactNode }) {
  const { c, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 44 }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft }}>
        <RowIcon size={19} color={c.primary} />
      </View>
      <T variant="bodyStrong" style={{ flex: 1 }}>
        {label}
      </T>
      {end}
    </View>
  );
}

/** A small two-way toggle that sits at the end of a row; the chosen side is raised. */
function Toggle<V extends string>({ label, options, value, onChange }: { label: string; options: { value: V; label: string }[]; value: V; onChange: (v: V) => void }) {
  const { c, font, rtl } = useTheme();
  const raised = { backgroundColor: c.isDark ? c.primarySoftBorder : colors.plum200, boxShadow: c.isDark ? raisedPillDark : raisedPill };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ ...rtl.row, padding: 3, borderRadius: radius.pill, backgroundColor: c.primarySoft }}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            hitSlop={{ top: 8, bottom: 8 }}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={[{ width: 70, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill }, active ? raised : null]}
          >
            <T variant="small" color={active ? c.primary : c.textMuted} numberOfLines={1} style={font(active ? '600' : '500')}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { c, font, lang, setThemePref, setLang, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user } = useMe();
  const { logout } = useAuth();

  const [push, setPush] = useState(false);
  useEffect(() => {
    void AsyncStorage.getItem(PUSH_KEY).then((v) => setPush(v === 'on'));
  }, []);
  const changePush = (on: boolean) => {
    setPush(on);
    void AsyncStorage.setItem(PUSH_KEY, on ? 'on' : 'off');
  };

  const askLogout = () => {
    const title = t('m.settings.logoutConfirm');
    if (Platform.OS === 'web') {
      // eslint-disable-next-line no-alert
      if (window.confirm(title)) void logout();
      return;
    }
    Alert.alert(title, undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('shell.signOut'), style: 'destructive', onPress: () => void logout() },
    ]);
  };

  const bg = c.isDark ? c.bg : colors.blush;
  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <BrandHero dim height={insets.top + 178 + HERO_OVERLAP}>
        <View style={{ flex: 1, justifyContent: 'space-between', paddingTop: insets.top + 10, paddingHorizontal: spacing.xl, paddingBottom: HERO_OVERLAP + 20 }}>
          <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
            <IconButton
              label={t('m.common.back')}
              icon={<ChevronLeft size={24} color="#fff" style={mirror} />}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
              style={{ backgroundColor: 'rgba(255,255,255,0.16)' }}
            />
            <T accessibilityRole="header" color="#fff" style={[font('600'), { flex: 1, fontSize: 24, lineHeight: 32, letterSpacing: lang === 'yi' ? 0 : -0.6 }]}>
              {t('m.settings.title')}
            </T>
          </View>
          <View style={{ ...rtl.row, alignItems: 'center', gap: 14 }}>
            <View style={{ borderRadius: 34, borderWidth: 2, borderColor: 'rgba(255,255,255,0.85)' }}>
              <Avatar name={user.name} size={60} />
            </View>
            <View style={{ flex: 1 }}>
              <T variant="heading" color="#fff" numberOfLines={1}>
                {user.name}
              </T>
              <T variant="small" color="rgba(255,255,255,0.85)" numberOfLines={1}>
                {user.email}
              </T>
            </View>
            <View style={{ paddingHorizontal: 12, height: 28, justifyContent: 'center', borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.16)' }}>
              <T variant="caption" color="#fff">
                {t(`enum.role.${user.role}`)}
              </T>
            </View>
          </View>
        </View>
      </BrandHero>

      <ScrollView
        style={{ flex: 1, marginTop: -HERO_OVERLAP, backgroundColor: bg, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet }}
        contentContainerStyle={{ paddingHorizontal: spacing.xl, paddingTop: 26, paddingBottom: insets.bottom + 32, gap: 24 }}
        showsVerticalScrollIndicator={false}
      >
        <Card>
          <SettingRow
            icon={Languages}
            label={t('m.settings.language')}
            end={
              <Toggle<Lang>
                label={t('m.settings.language')}
                options={[
                  { value: 'en', label: 'English' },
                  { value: 'yi', label: 'ייִדיש' },
                ]}
                value={lang}
                onChange={(l) => void setLang(l)}
              />
            }
          />
          <Divider style={{ marginVertical: 12 }} />
          <SettingRow
            icon={Palette}
            label={t('m.settings.theme')}
            end={
              // Until one is chosen the app follows the phone, so this shows the one in use.
              <Toggle<'light' | 'dark'>
                label={t('m.settings.theme')}
                options={[
                  { value: 'light', label: t('m.settings.light') },
                  { value: 'dark', label: t('m.settings.dark') },
                ]}
                value={c.isDark ? 'dark' : 'light'}
                onChange={(p) => void setThemePref(p)}
              />
            }
          />
          <Divider style={{ marginVertical: 12 }} />
          <SettingRow
            icon={Bell}
            label={t('m.settings.push')}
            end={
              <Switch
                value={push}
                onValueChange={changePush}
                accessibilityLabel={t('m.settings.push')}
                trackColor={{ false: c.border, true: c.primary }}
                thumbColor="#fff"
                ios_backgroundColor={c.border}
                {...(Platform.OS === 'web' ? { activeThumbColor: '#fff' } : {})}
              />
            }
          />
          <Divider style={{ marginVertical: 12 }} />
          <SettingRow icon={Info} label={t('m.settings.version')} end={<T muted>{Constants.expoConfig?.version ?? '1.0.0'}</T>} />
        </Card>

        <Button title={t('shell.signOut')} variant="destructive" size="lg" fullWidth icon={<LogOut size={18} color="#fff" style={mirror} />} onPress={askLogout} style={{ backgroundColor: colors.signOut, borderTopWidth: 0, boxShadow: raisedRed }} />
      </ScrollView>
    </View>
  );
}
