import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { Screen, T } from '@/src/components/ui';
import { ListView } from '@/src/platform/ListView';

/** One person's tasks: the platform's own list of open tasks, narrowed to them. */
export default function TeamMemberScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Screen>
      <ListView
        key={id}
        open="tasks.open"
        within={[{ field: 'assignee', op: 'in', value: [id] }]}
        emptyText={t('team.noTasks')}
        bottomInset={insets.bottom}
        header={(title, count) => <ScreenHeader title={name ?? t('team.title')} subtitle={title} right={count === undefined ? undefined : <T variant="small" muted tabular accessibilityLabel={t('m.list.count', { count })}>{count}</T>} />}
      />
    </Screen>
  );
}
