import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { action, queueTasks, request } from '@/src/api/live';
import { TaskCard } from '@/src/components/domain';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Avatar, Card, Divider, ErrorState, ListSkeleton, Screen, SectionHeader, T } from '@/src/components/ui';
import { useTaskActions } from '@/src/features/useTaskActions';
import { usePage, useRows } from '@/src/platform/hooks';
import { useMe } from '@/src/store/auth';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

/** The choices also hold "Me" and the shared groups, which are not people. */
const MEMBER = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;

/** The team's people, each opening their tasks, and the shared tasks nobody has taken. The platform decides what each reader sees. */
export default function TeamScreen() {
  const { t } = useTranslation();
  const { c, lang, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const qc = useQueryClient();
  const { user } = useMe();
  const actions = useTaskActions();
  const people = useRows({ list: 'tasks.all', optionsFor: { field: 'assignee' } });
  // Only an administrator is told the roles; everyone else sees the names.
  const members = useQuery({ queryKey: ['rows', lang, 'members'], queryFn: () => action<{ members: { id: string; roles: string[] }[] }>('list_members', {}), retry: false });
  const queue = useQuery({ queryKey: ['me', user.id, 'fallbackQueue'], queryFn: async () => (await request<{ fallbackQueue: { key: string; label: string } | null }>('GET', '/me')).fallbackQueue, staleTime: 60_000 }).data;
  const waiting = useQuery({ queryKey: ['rows', lang, 'queue', queue?.key], queryFn: () => queueTasks(queue!.key), enabled: !!queue });

  const options = people.data?.pages[0]?.options;
  const listed = (options?.items ?? []).filter((o) => MEMBER.test(o.key));
  const roles = new Map((members.data?.members ?? []).map((m) => [m.id, m.roles.join(', ')]));
  // The office's shared lists, as its Tasks page names them.
  const tasksPage = usePage({ path: '/tasks' }).data?.view;
  const shared = (tasksPage ? [tasksPage, ...tasksPage.children] : []).find((n) => n.list)?.list?.panel.nodes.filter((n) => n.ref.startsWith('tasks.queue')) ?? [];
  const refresh = () => void qc.invalidateQueries({ queryKey: ['rows', lang] });
  return (
    <Screen>
      <ScreenHeader title={t('team.title')} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} refreshControl={<RefreshControl refreshing={people.isRefetching} onRefresh={refresh} tintColor={c.primary} />}>
        {people.isLoading ? (
          <ListSkeleton />
        ) : people.isError ? (
          <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void people.refetch()} />
        ) : (
          <>
            <SectionHeader title={t('m.team.people')} style={{ marginTop: 8 }} />
            <Card style={{ marginHorizontal: spacing.lg, paddingVertical: 4 }}>
              {listed.length ? null : <T muted>{t('m.list.empty')}</T>}
              {listed.map((p, i) => (
                <View key={p.key}>
                  {i ? <Divider /> : null}
                  <Pressable onPress={() => router.push({ pathname: '/team/[id]', params: { id: p.key, name: p.label } } as never)} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 60, opacity: pressed ? 0.6 : 1 })}>
                    <Avatar name={p.label} />
                    <View style={{ flex: 1 }}>
                      <T variant="bodyStrong" numberOfLines={1}>
                        {p.label + (p.key === user.id ? ` · ${t('common.you')}` : '')}
                      </T>
                      {roles.get(p.key) ? (
                        <T variant="small" muted numberOfLines={1}>
                          {roles.get(p.key)}
                        </T>
                      ) : null}
                    </View>
                    <ChevronRight size={18} color={c.textMuted} style={mirror} />
                  </Pressable>
                </View>
              ))}
            </Card>
            <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingTop: 8 }}>
              {t('m.team.hint')}
            </T>
          </>
        )}
        {shared.length ? (
          <>
            <SectionHeader title={t('m.team.shared')} />
            <Card style={{ marginHorizontal: spacing.lg, paddingVertical: 4 }}>
              {shared.map((n, i) => (
                <View key={n.id}>
                  {i ? <Divider /> : null}
                  <Pressable onPress={() => router.push({ pathname: '/list/[...path]', params: { path: ['tasks'], list: n.id } } as never)} accessibilityRole="button" style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 12, minHeight: 52, opacity: pressed ? 0.6 : 1 })}>
                    <T variant="bodyStrong" style={{ flex: 1 }}>
                      {n.label}
                    </T>
                    <ChevronRight size={18} color={c.textMuted} style={mirror} />
                  </Pressable>
                </View>
              ))}
            </Card>
          </>
        ) : null}
        {queue ? (
          <>
            <SectionHeader title={queue.label} />
            <T variant="small" muted style={{ paddingHorizontal: spacing.lg, paddingBottom: 10 }}>
              {t('m.team.unassigned')}
            </T>
            {waiting.isLoading ? <ListSkeleton rows={2} /> : waiting.isError ? <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void waiting.refetch()} /> : null}
            {waiting.data && !waiting.data.length ? <T muted style={{ paddingHorizontal: spacing.lg }}>{t('team.noTasks')}</T> : null}
            <View style={{ gap: 10 }}>
              {waiting.data?.map((task) => (
                <TaskCard key={task.id} task={task} onClaim={actions.doClaim} />
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
      {actions.snoozeSheet}
    </Screen>
  );
}
