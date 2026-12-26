import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Building2, CheckSquare, Send, Sparkles, Trash2, User } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, USE_MOCK } from '@/src/api';
import { SoonScreen } from '@/src/components/SoonScreen';
import { TabHeader } from '@/src/components/TabHeader';
import { Button, Card, IconButton, Input, Screen, T, useToast } from '@/src/components/ui';
import { keys } from '@/src/features/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, shadow, spacing } from '@/src/theme/tokens';
import type { AssistantMessage, AssistantRecord } from '@/src/types';
import { useTabContentInset } from '@/src/features/tabBar';

const newId = () => `am_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

export default function AssistantRoute() {
  const { t } = useTranslation();
  return USE_MOCK ? <AssistantScreen /> : <SoonScreen header={<TabHeader title={t('m.tabs.assistant')} />} />;
}

function AssistantScreen() {
  const { t } = useTranslation();
  const tabInset = useTabContentInset();
  const { c, font, rtl, mirror } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const history = useQuery({ queryKey: keys.assistantHistory, queryFn: () => api.getAssistantHistory() });
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());
  const listRef = useRef<FlatList<AssistantMessage>>(null);

  useEffect(() => {
    if (history.data) setMessages(history.data);
  }, [history.data]);

  const persist = (next: AssistantMessage[]) => {
    setMessages(next);
    void api.saveAssistantHistory(next).then(() => qc.setQueryData(keys.assistantHistory, next));
  };

  const ask = useMutation({
    mutationFn: (message: string) => api.assistantQuery({ message }),
    onSuccess: (res, message) => {
      void message;
      setMessages((prev) => {
        const next: AssistantMessage[] = [...prev, { id: newId(), role: 'assistant', at: new Date().toISOString(), text: res.text, response: res }];
        void api.saveAssistantHistory(next);
        return next;
      });
    },
    onError: () => toast.show(t('common.error'), 'error'),
  });

  const apply = useMutation({
    mutationFn: (proposalId: string) => api.assistantApply({ proposalId }),
    onSuccess: (_r, proposalId) => {
      persist(
        messages.map((m) =>
          m.response?.type === 'proposal' && m.response.proposal.id === proposalId
            ? { ...m, response: { ...m.response, proposal: { ...m.response.proposal, applied: true } } }
            : m,
        ),
      );
      void qc.invalidateQueries({ queryKey: ['contact'] });
      void qc.invalidateQueries({ queryKey: ['contacts'] });
      toast.show(t('m.assistant.applied'), 'success');
    },
    onError: () => toast.show(t('common.error'), 'error'),
  });

  const send = (text: string) => {
    const body = text.trim();
    if (!body || ask.isPending) return;
    setDraft('');
    const next: AssistantMessage[] = [...messages, { id: newId(), role: 'user', at: new Date().toISOString(), text: body }];
    persist(next);
    ask.mutate(body);
  };

  const openRecord = (r: AssistantRecord) => {
    if (r.kind === 'contact') router.push(`/contact/${r.id}`);
    else if (r.kind === 'property') router.push(`/property/${r.id}`);
    else router.push(`/task/${r.id}`);
  };

  const renderItem = ({ item }: { item: AssistantMessage }) => {
    if (item.role === 'user') {
      return (
        <View style={{ alignItems: rtl.alignEnd, paddingHorizontal: spacing.lg, marginBottom: 10 }}>
          <View style={{ maxWidth: '82%', backgroundColor: c.primary, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, ...rtl.radius({ bottomEnd: 6 }) }}>
            <T color={c.onPrimary}>{item.text}</T>
          </View>
        </View>
      );
    }
    const res = item.response;
    const text = item.text === '__NOTICE__' ? t('ai.notice') : item.text;
    return (
      <View style={{ paddingHorizontal: spacing.lg, marginBottom: 10, gap: 8 }}>
        <View style={{ ...rtl.row, gap: 8, alignItems: 'flex-end' }}>
          <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Sparkles size={15} color={c.primary} />
          </View>
          <View style={[{ flex: 1, maxWidth: '85%', backgroundColor: c.card, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, ...rtl.radius({ bottomStart: 6 }) }, shadow.raised]}>
            <T>{text}</T>
          </View>
        </View>
        {res?.type === 'records' && res.records.length ? (
          <View style={{ ...rtl.margin({ start: 36 }), gap: 6 }}>
            {res.records.map((r) => (
              <Pressable
                key={`${r.kind}_${r.id}`}
                onPress={() => openRecord(r)}
                style={({ pressed }) => [{ ...rtl.row, alignItems: 'center', gap: 10, backgroundColor: c.card, borderRadius: radius.card, padding: 12, opacity: pressed ? 0.8 : 1 }, shadow.raised]}
              >
                {r.kind === 'contact' ? <User size={18} color={c.primary} /> : r.kind === 'property' ? <Building2 size={18} color={c.primary} /> : <CheckSquare size={18} color={c.primary} />}
                <View style={{ flex: 1 }}>
                  <T variant="bodyStrong" numberOfLines={1}>
                    {r.title}
                  </T>
                  <T variant="small" muted numberOfLines={1}>
                    {r.subtitle}
                  </T>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
        {res?.type === 'proposal' ? (
          <Card style={{ ...rtl.margin({ start: 36 }), borderWidth: 1, borderColor: c.primarySoft }}>
            <T variant="label" color={c.primary} style={{ marginBottom: 6 }}>
              {t('m.assistant.proposal')}
            </T>
            <T variant="bodyStrong">{res.proposal.title}</T>
            <T variant="small" muted style={{ marginTop: 4 }}>
              {res.proposal.description}
            </T>
            <View style={{ ...rtl.row, gap: 8, marginTop: 12 }}>
              {res.proposal.applied ? (
                <T variant="small" color={c.success} style={font('600')}>
                  {t('m.assistant.applied')}
                </T>
              ) : dismissed.has(res.proposal.id) ? (
                <T variant="small" muted>
                  {t('m.assistant.dismissed')}
                </T>
              ) : (
                <>
                  <Button title={t('m.assistant.confirm')} size="sm" loading={apply.isPending} onPress={() => apply.mutate(res.proposal.id)} />
                  <Button title={t('m.assistant.dismiss')} size="sm" variant="outline" onPress={() => setDismissed(new Set(dismissed).add(res.proposal.id))} />
                </>
              )}
            </View>
          </Card>
        ) : null}
      </View>
    );
  };

  const examples = ['ai.ex1', 'ai.ex2', 'ai.ex3', 'ai.ex4'];

  return (
    <Screen>
      <TabHeader
        title={t('ai.title')}
        subtitle={t('ai.subtitle')}
        right={
          messages.length ? (
            <IconButton
              label={t('m.assistant.clear')}
              icon={<Trash2 size={20} color={c.textMuted} />}
              onPress={() => {
                persist([]);
                setDismissed(new Set());
              }}
            />
          ) : undefined
        }
      />
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }} keyboardVerticalOffset={0}>
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(m) => m.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingVertical: 12, flexGrow: 1 }}
          onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={
            messages.length === 0 ? (
              <View style={{ paddingHorizontal: spacing.lg, gap: 12 }}>
                <Card>
                  <View style={{ ...rtl.row, gap: 10, alignItems: 'center', marginBottom: 8 }}>
                    <Sparkles size={18} color={c.primary} />
                    <T variant="bodyStrong">{t('ai.title')}</T>
                  </View>
                  <T variant="small" muted>
                    {t('m.assistant.welcome')}
                  </T>
                </Card>
                <T variant="label" muted>
                  {t('ai.tryAsking')}
                </T>
                {examples.map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => send(t(k))}
                    style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 12, borderRadius: radius.card, backgroundColor: pressed ? c.primarySoft : c.card, borderWidth: 1, borderColor: c.border })}
                  >
                    <T>{t(k)}</T>
                  </Pressable>
                ))}
              </View>
            ) : null
          }
          ListFooterComponent={
            ask.isPending ? (
              <View style={{ ...rtl.row, gap: 8, alignItems: 'center', paddingHorizontal: spacing.lg + 36, paddingVertical: 6 }}>
                <ActivityIndicator size="small" color={c.primary} />
                <T variant="small" muted>
                  {t('m.assistant.thinking')}
                </T>
              </View>
            ) : null
          }
        />
        <View style={{ ...rtl.row, gap: 8, alignItems: 'flex-end', paddingHorizontal: spacing.lg, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8) + (tabInset ? tabInset - insets.bottom : 0), borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.bg }}>
          <Input
            value={draft}
            onChangeText={setDraft}
            placeholder={t('ai.placeholder')}
            multiline
            containerStyle={{ flex: 1, maxHeight: 120 }}
            onSubmitEditing={() => send(draft)}
            blurOnSubmit
          />
          <IconButton label={t('common.send')} icon={<Send size={20} color={c.onPrimary} style={mirror} />} variant="primary" onPress={() => send(draft)} disabled={!draft.trim() || ask.isPending} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
