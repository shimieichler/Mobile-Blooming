import { useRouter } from 'expo-router';
import { Plus } from 'lucide-react-native';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { EmptyState, ErrorState, IconButton, ListSkeleton, Screen } from '@/src/components/ui';
import { CalendarView } from '@/src/platform/CalendarView';
import { usePage } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';

/** The section of the platform's day page that its Calendar menu item shows. */
const PLAN = 'part.today.sec_plan';

export default function CalendarScreen() {
  const { t } = useTranslation();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const page = usePage({ path: '/calendar' });
  const plan = page.data?.view.children.find((n) => n.key === PLAN);
  const list = plan?.settings.list;
  const canCreate = !!plan?.list?.actions?.toolbar.includes('create');
  return (
    <Screen>
      <ScreenHeader title={t('common.calendar')} right={canCreate ? <IconButton label={t('tasks.newTask')} icon={<Plus size={22} color={c.onPrimary} />} variant="primary" onPress={() => router.push('/task/new')} /> : undefined} />
      {typeof list === 'string' ? (
        <CalendarView request={{ list }} node={plan} canCreate={canCreate} bottomInset={insets.bottom} />
      ) : page.isError ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void page.refetch()} />
      ) : page.data ? (
        <EmptyState title={t('m.list.empty')} />
      ) : (
        <ListSkeleton rows={4} />
      )}
    </Screen>
  );
}
