import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/ScreenHeader';
import { EmptyState, ErrorState, ListSkeleton, Screen, SegmentedControl } from '@/src/components/ui';
import { usePage } from '@/src/platform/hooks';
import { EditField, HeadingEdit } from '@/src/platform/EditField';
import { RecordMenu } from '@/src/platform/RecordMenu';
import { StageMove } from '@/src/platform/StageMove';
import type { Column } from '@/src/platform/api';
import { LinkedLists, RecordCards, RecordHeading, RecordInsets, RecordList, recordTabs } from '@/src/platform/RecordParts';
import { rowOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';

/** Any record of the platform: its title, status, cards and lists, as the platform lays them out. */
export default function RecordScreen() {
  const { type, id } = useLocalSearchParams<{ type: string; id: string }>();
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const ctx = { type, id };
  const page = usePage({ ctx });
  const [editing, setEditing] = useState<Column | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  const row = rowOf(page.data, id);
  if (!page.data || !row) {
    const code = (page.error as { code?: string } | null)?.code;
    return (
      <Screen>
        <ScreenHeader />
        {page.isLoading ? <ListSkeleton rows={3} /> : page.data || code === 'not_found' || code === 'forbidden' ? <EmptyState title={t('m.list.notFound')} /> : <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void page.refetch()} />}
      </Screen>
    );
  }
  const stage = page.data.rows!.answer.columns.find((x) => x.moveMenu && x.field === page.data!.view.settings.status);
  const tabs = recordTabs(page.data);
  const tab = tabs.find((x) => x.key === picked) ?? tabs[0];
  const refresh = () => {
    void page.refetch();
    void qc.invalidateQueries({ queryKey: ['rows', lang] });
  };
  return (
    <Screen>
      <ScreenHeader title={page.data.view.label} right={<RecordMenu page={page.data} row={row} type={type} />} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + 40, gap: 12 }}
        refreshControl={<RefreshControl refreshing={page.isRefetching} onRefresh={refresh} tintColor={c.primary} />}
      >
        <RecordHeading page={page.data} id={id} edit={<HeadingEdit page={page.data} row={row} type={type} onEdit={setEditing} />}>
          {stage ? <StageMove key={id} page={page.data} row={row} ctx={ctx} column={stage} /> : null}
        </RecordHeading>
        <RecordCards page={page.data} id={id} onEdit={setEditing} />
        <RecordInsets page={page.data} ctx={ctx} />
        <LinkedLists page={page.data} ctx={ctx} />
        {tabs.length > 1 ? (
          <View style={{ marginHorizontal: -spacing.lg, marginTop: 6 }}>
            <SegmentedControl scrollable value={tab!.key} onChange={setPicked} options={tabs.map((x) => ({ value: x.key, label: x.label, count: x.count }))} />
          </View>
        ) : null}
        {tab?.lists.map((n) => <RecordList key={n.id} node={n} ctx={ctx} titled={tabs.length === 1 || tab.lists.length > 1} />)}
      </ScrollView>
      <EditField page={page.data} row={row} ctx={ctx} column={editing} onClose={() => setEditing(null)} />
    </Screen>
  );
}
