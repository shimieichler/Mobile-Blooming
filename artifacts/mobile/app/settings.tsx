import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { Bell, ChevronLeft, ChevronRight, Database, Info, Languages, LogOut, Moon, Palette, Smartphone, Sun } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandHero, HERO_OVERLAP } from '@/src/components/BrandHero';
import { Avatar, Button, Card, Divider, IconButton, T } from '@/src/components/ui';
import type { Lang } from '@/src/i18n';
import { useAuth, useMe } from '@/src/store/auth';
import { useTheme, type ThemePref } from '@/src/theme/ThemeProvider';
import { colors, radius, raisedPill, raisedPillDark, spacing } from '@/src/theme/tokens';

type Icon = React.ComponentType<{ size: number; color: string }>;

/** The raised light-plum fill of the sign-in button. */
function useRaised() {
  const { c } = useTheme();
  return { backgroundColor: c.isDark ? c.primarySoftBorder : colors.plum200, boxShadow: c.isDark ? raisedPillDark : raisedPill };
}

/** A setting: its icon in a soft plum circle, its name, and its value or action at the end. */
function SettingRow({ icon: RowIcon, label, sub, end }: { icon: Icon; label: string; sub?: string; end?: React.ReactNode }) {
  const { c, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 44 }}>
      <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primarySoft }}>
        <RowIcon size={19} color={c.primary} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{label}</T>
        {sub ? (
          <T variant="small" muted>
            {sub}
          </T>
        ) : null}
      </View>
      {end}
    </View>
  );
}

/** One choice out of a few, in a track; the chosen one is raised. */
function Choice<V extends string>({ options, value, onChange }: { options: { value: V; label: string; icon?: Icon }[]; value: V; onChange: (v: V) => void }) {
  const { c, font, rtl } = useTheme();
  const raised = useRaised();
  return (
    <View accessibilityRole="radiogroup" style={{ ...rtl.row, gap: 4, padding: 4, marginTop: 12, borderRadius: radius.pill, backgroundColor: c.primarySoft }}>
      {options.map((o) => {
        const active = o.value === value;
        const color = active ? c.primary : c.textMuted;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={[{ ...rtl.row, flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.pill }, active ? raised : null]}
          >
            {o.icon ? <o.icon size={16} color={color} /> : null}
            <T variant="small" color={color} numberOfLines={1} style={font(active ? '600' : '500')}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <T variant="label" muted style={{ paddingHorizontal: 4 }}>
        {title}
      </T>
      <Card>{children}</Card>
    </View>
  );
}

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { c, font, lang, themePref, setThemePref, setLang, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const raised = useRaised();
  const { user } = useMe();
  const { logout } = useAuth();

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
        <Group title={t('m.settings.appearance')}>
          <SettingRow icon={Languages} label={t('m.settings.language')} />
          <Choice<Lang>
            options={[
              { value: 'en', label: 'English' },
              { value: 'yi', label: 'ייִדיש' },
            ]}
            value={lang}
            onChange={(l) => void setLang(l)}
          />
          <Divider style={{ marginVertical: 16 }} />
          <SettingRow icon={Palette} label={t('m.settings.theme')} />
          <Choice<ThemePref>
            options={[
              { value: 'system', label: t('m.settings.system'), icon: Smartphone },
              { value: 'light', label: t('m.settings.light'), icon: Sun },
              { value: 'dark', label: t('m.settings.dark'), icon: Moon },
            ]}
            value={themePref}
            onChange={(p) => void setThemePref(p)}
          />
        </Group>

        <Group title={t('m.settings.notifications')}>
          <SettingRow icon={Bell} label={t('m.settings.notifications')} sub={t('m.settings.notifPhase')} />
          {Platform.OS !== 'web' ? (
            <>
              <Divider style={{ marginTop: 14 }} />
              <Pressable
                onPress={() => void Linking.openSettings()}
                accessibilityRole="button"
                style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', minHeight: 48, marginBottom: -10, opacity: pressed ? 0.6 : 1 })}
              >
                <T color={c.primary} style={[font('500'), { flex: 1 }]}>
                  {t('m.settings.openSystem')}
                </T>
                <ChevronRight size={18} color={c.primary} style={mirror} />
              </Pressable>
            </>
          ) : null}
        </Group>

        <Group title={t('m.settings.about')}>
          <SettingRow icon={Info} label={t('m.settings.version')} end={<T muted>{Constants.expoConfig?.version ?? '1.0.0'}</T>} />
          <Divider style={{ marginVertical: 12 }} />
          <SettingRow icon={Database} label={t('m.settings.dataSource')} end={<T muted>{t('m.settings.envLive')}</T>} />
        </Group>

        <Button title={t('shell.signOut')} variant="secondary" size="lg" fullWidth icon={<LogOut size={18} color={c.primary} style={mirror} />} onPress={askLogout} style={raised} />
      </ScrollView>
    </View>
  );
}
