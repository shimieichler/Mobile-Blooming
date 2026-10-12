import { useQuery } from '@tanstack/react-query';
import { Check } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listMockAgents } from '@/src/api/mock/api';
import { Avatar, Button, T, useToast } from '@/src/components/ui';
import { useRtlRestart } from '@/src/features/useRtlRestart';
import { useAuth } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { colors, radius, shadow, spacing } from '@/src/theme/tokens';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { c, lang, font } = useTheme();
  const insets = useSafeAreaInsets();
  const { login } = useAuth();
  const toast = useToast();
  const switchLang = useRtlRestart();
  const agents = useQuery({ queryKey: ['mockAgents'], queryFn: listMockAgents });
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onContinue = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await login(selected);
    } catch (e) {
      const code = (e as { code?: string }).code;
      toast.show(code === 'agents_only' ? t('m.login.agentsOnly') : t('common.error'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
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
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T variant="label" color="rgba(255,255,255,0.75)">
            {t('login.eyebrow')}
          </T>
          <View style={{ flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.14)', borderRadius: radius.pill, padding: 3 }}>
            {(['en', 'yi'] as const).map((l) => {
              const active = l === lang;
              return (
                <Pressable
                  key={l}
                  onPress={() => void switchLang(l)}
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

      <ScrollView contentContainerStyle={{ padding: spacing.xl, paddingBottom: insets.bottom + 120 }}>
        <T variant="heading">{t('login.title')}</T>
        <T variant="small" muted style={{ marginTop: 4, marginBottom: 16 }}>
          {t('m.login.pickAgent')}
        </T>
        <View style={{ gap: 10 }}>
          {agents.data?.map((u) => {
            const active = selected === u.id;
            return (
              <Pressable
                key={u.id}
                onPress={() => setSelected(u.id)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  {
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: radius.card,
                    backgroundColor: c.card,
                    borderWidth: 2,
                    borderColor: active ? c.primary : 'transparent',
                    transform: [{ scale: pressed ? 0.985 : 1 }],
                  },
                  shadow.raised,
                ]}
              >
                <Avatar name={u.name} size={44} />
                <View style={{ flex: 1 }}>
                  <T variant="bodyStrong">{u.name}</T>
                  <T variant="small" muted>
                    {t('enum.role.agent')} · {u.email}
                  </T>
                </View>
                {active ? <Check size={20} color={c.primary} /> : null}
              </Pressable>
            );
          })}
        </View>
        <T variant="caption" muted style={{ marginTop: 20 }}>
          {t('login.demoNote')}
        </T>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: spacing.xl, paddingBottom: insets.bottom + 16 }}>
        <Button
          title={busy ? t('m.login.signingIn') : t('login.continue')}
          size="lg"
          fullWidth
          loading={busy}
          disabled={!selected}
          onPress={() => void onContinue()}
        />
      </View>
    </View>
  );
}
