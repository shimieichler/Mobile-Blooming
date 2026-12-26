import { useRouter } from 'expo-router';
import { Bell, CheckCheck } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, RefreshControl } from 'react-native';
import { USE_MOCK } from '@/src/api';
import { AlertRow } from '@/src/components/domain';
import { SoonScreen } from '@/src/components/SoonScreen';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Divider, EmptyState, ErrorState, IconButton, ListSkeleton, Screen, useToast } from '@/src/components/ui';
import { useNotificationMutations, useNotifications } from '@/src/features/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import type { Notification } from '@/src/types';

/** Map web deep links (/tasks/:id, /contacts/:id, /properties/:id, /deals/:id) to app routes. */
export function routeForLink(link: string | null): string | null {
  if (!link) return null;
  const m = link.match(/^\/?(tasks|contacts|properties|deals)\/([^/?#]+)/);
  if (!m) return null;
  const [, kind, id] = m;
  if (kind === 'tasks') return `/task/${id}`;
  if (kind === 'contacts') return `/contact/${id}`;
  if (kind === 'properties') return `/property/${id}`;
  return null; // deals: handled by caller (property sheet needs a property id)
}

export default function AlertsRoute() {
  const { t } = useTranslation();
  return USE_MOCK ? <AlertsScreen /> : <SoonScreen header={<ScreenHeader title={t('m.alerts.title')} />} />;
}

function AlertsScreen() {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const router = useRouter();
  const toast = useToast();
  const q = useNotifications();
  const { setRead, readAll } = useNotificationMutations();
  const unread = q.data?.filter((n) => !n.read).length ?? 0;

  const open = (n: Notification) => {
    if (!n.read) setRead.mutate({ id: n.id, read: true });
    const route = routeForLink(n.link);
    if (route) router.push(route as never);
    else if (n.link) toast.show(t('m.alerts.unknownLink'), 'hint');
  };

  return (
    <Screen>
      <ScreenHeader
        title={t('m.alerts.title')}
        subtitle={unread ? `${unread} ${t('notifications.unread')}` : undefined}
        right={unread ? <IconButton label={t('notifications.markAll')} icon={<CheckCheck size={22} color={c.primary} />} onPress={() => readAll.mutate()} /> : undefined}
      />
      {q.isLoading ? (
        <ListSkeleton />
      ) : q.isError ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void q.refetch()} />
      ) : (
        <FlatList
          data={q.data}
          keyExtractor={(n) => n.id}
          renderItem={({ item }) => <AlertRow item={item} onPress={() => open(item)} />}
          ItemSeparatorComponent={() => <Divider style={rtl.margin({ start: 68 })} />}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={c.primary} />}
          contentContainerStyle={{ paddingBottom: 40 }}
          ListEmptyComponent={<EmptyState icon={<Bell size={24} color={c.primary} />} title={t('notifications.empty')} body={t('m.alerts.emptyBody')} />}
        />
      )}
    </Screen>
  );
}
