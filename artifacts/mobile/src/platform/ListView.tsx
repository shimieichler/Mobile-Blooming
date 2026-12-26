import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Inbox, Search, SlidersHorizontal } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Button, Divider, EmptyState, ErrorState, HScroll, IconButton, Input, ListSkeleton, Pill, Sheet, SheetOption, T } from '@/src/components/ui';
import { useDebounced } from '@/src/features/useDebounced';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import type { Column, FilterRow, Page, PlatformRow, RowsRequest } from './api';
import { DataIcon } from './DataIcon';
import { usePage, useRows } from './hooks';
import { useOpenRow } from './open';
import { RowItem } from './RowItem';

type Filters = Record<string, string[]>;
const HEADING = 'heading';
/** The filters a phone sheet can offer: a field with a short list of choices, matched as "is any of". */
const PICKS = 'in';
const canPick = (c: Column) => c.filterable && !!c.options?.length && c.operators.some((o) => o.op === PICKS);

/** The open list's name, for a header that sits outside the list. */
export function pageTitle(page: Page | undefined): string | undefined {
  return page?.rows?.answer.view.label ?? page?.view.label;
}

/** Any list page of the platform: its lists, counts, search, filters and rows, all as served for `path`. */
export function ListView({ path, header, bottomInset, onLongPress }: { path: string; header: (title: string | undefined, count: number | undefined) => React.ReactNode; bottomInset: number; onLongPress?: (row: PlatformRow) => void }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const qc = useQueryClient();
  const openRow = useOpenRow();
  const [list, setList] = useState<string | undefined>();
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed, 250).trim();
  const [tile, setTile] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({});
  const [sheet, setSheet] = useState<'lists' | 'filters' | null>(null);

  const page = usePage(list ? { path, list } : { path });
  const served = page.data?.rows;
  const tiles = (page.data?.view.children ?? []).filter((n) => n.display.renderer === 'count');
  const tapped = tiles.find((n) => n.id === tile);

  const chosen: FilterRow[] = [
    ...((tapped?.settings.filters as FilterRow[] | undefined) ?? []),
    ...Object.entries(filters).filter(([, v]) => v.length).map(([field, value]) => ({ field, op: PICKS, value })),
  ];
  const narrowed = !!search || chosen.length > 0;
  const ask: RowsRequest | null = served ? { ...served.request, ...(search ? { search } : {}), ...(chosen.length ? { filters: chosen } : {}) } : null;
  const rows = useRows(ask, !narrowed && served ? { answer: served.answer, at: page.dataUpdatedAt } : undefined);
  const answer = rows.data?.pages[0] ?? served?.answer;
  const items = useMemo(() => rows.data?.pages.flatMap((p) => p.rows) ?? [], [rows.data]);

  const panel = page.data?.view.list?.panel;
  const nodes = panel?.nodes ?? [];
  const depth = (id: string | null): number => (id ? 1 + depth(nodes.find((n) => n.id === id)?.parentId ?? null) : 0);
  const pickable = (served?.answer.columns ?? []).filter(canPick);
  const active = Object.values(filters).filter((v) => v.length).length;
  const reset = () => {
    setTile(null);
    setFilters({});
  };
  const go = (id: string | undefined) => {
    setList(id);
    reset();
    setSheet(null);
  };
  const toggle = (field: string, key: string) =>
    setFilters((f) => ({ ...f, [field]: f[field]?.includes(key) ? f[field].filter((k) => k !== key) : [...(f[field] ?? []), key] }));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['page', lang] });
    void qc.invalidateQueries({ queryKey: ['rows', lang] });
  };

  const counts = page.data?.counts.answer.nodes ?? [];
  const top = (
    <>
      {header(pageTitle(page.data), answer?.total)}
      <View style={{ paddingHorizontal: spacing.lg, gap: 10, paddingBottom: 8 }}>
        <View style={{ ...rtl.row, gap: 8, alignItems: 'center' }}>
          <Input value={typed} onChangeText={setTyped} onClear={() => setTyped('')} placeholder={t('m.common.search')} leading={<Search size={18} color={c.textMuted} />} containerStyle={{ flex: 1 }} returnKeyType="search" autoCorrect={false} />
          {pickable.length ? (
            <IconButton label={t('m.tasks.filters')} icon={<SlidersHorizontal size={20} color={active ? c.onPrimary : c.text} />} variant={active ? 'primary' : 'soft'} badge={active || undefined} onPress={() => setSheet('filters')} />
          ) : null}
        </View>
        {nodes.length > 1 ? (
          <Pressable onPress={() => setSheet('lists')} accessibilityRole="button" accessibilityLabel={t('m.list.lists')} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 6, alignSelf: rtl.alignStart, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 })}>
            <T variant="small" color={c.primary} numberOfLines={1}>
              {served?.answer.view.label ?? t('m.list.lists')}
            </T>
            <ChevronDown size={16} color={c.primary} />
          </Pressable>
        ) : null}
      </View>
      {tiles.length ? (
        <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 8, paddingBottom: 8 }} style={{ flexGrow: 0 }}>
          {tiles.map((n) => {
            const count = counts.find((x) => x.id === n.id);
            // A count either narrows this list or opens a list of its own.
            const narrows = n.settings.tap === 'filter';
            const on = narrows ? tile === n.id : list === n.viewId;
            return <Pill key={n.id} label={n.label + (typeof count?.value === 'number' ? '  ' + count.value : '')} selected={on} tone={count?.tone === 'danger' && !!count.value ? 'danger' : 'neutral'} onPress={() => (narrows ? setTile(on ? null : n.id) : go(on ? undefined : n.viewId))} />;
          })}
        </HScroll>
      ) : null}
    </>
  );

  const failed = page.isError && !page.data ? page : rows.isError && !rows.data ? rows : null;
  return (
    <View style={{ flex: 1 }}>
      {top}
      {failed ? (
        <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void failed.refetch()} />
      ) : page.data && !served ? (
        <EmptyState icon={<Inbox size={24} color={c.primary} />} title={t('m.menu.group.coming_soon')} body={t('m.soon.body')} />
      ) : !answer || rows.isLoading ? (
        <ListSkeleton />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => <RowItem row={item} answer={answer} onPress={openRow({ type: answer.view.entity, id: item.id })} onLongPress={onLongPress ? () => onLongPress(item) : undefined} />}
          ItemSeparatorComponent={() => <Divider style={{ marginHorizontal: spacing.lg }} />}
          contentContainerStyle={{ paddingBottom: bottomInset + 24 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={() => {
            if (rows.hasNextPage && !rows.isFetchingNextPage) void rows.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          ListFooterComponent={rows.isFetchingNextPage ? <ActivityIndicator color={c.primary} style={{ margin: 16 }} /> : null}
          refreshControl={<RefreshControl refreshing={page.isRefetching} onRefresh={refresh} tintColor={c.primary} />}
          ListEmptyComponent={
            narrowed ? (
              <EmptyState icon={<Inbox size={24} color={c.primary} />} title={t('m.list.noMatch')} action={chosen.length ? <Button title={t('m.tasks.clearFilters')} variant="secondary" onPress={reset} /> : undefined} />
            ) : (
              <EmptyState icon={<Inbox size={24} color={c.primary} />} title={answer.emptyText ?? t('m.list.empty')} />
            )
          }
        />
      )}

      <Sheet visible={sheet === 'lists'} onClose={() => setSheet(null)} title={t('m.list.lists')}>
        {nodes.map((n) =>
          n.renderer === HEADING ? (
            <T key={n.id} variant="label" muted style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 }}>
              {n.label}
            </T>
          ) : (
            <View key={n.id} style={rtl.padding({ start: depth(n.parentId) * 16 })}>
              <SheetOption label={n.label} icon={n.icon ? <DataIcon name={n.icon} size={18} color={c.textMuted} /> : undefined} selected={list ? n.id === list : n.id === served?.answer.view.id} onPress={() => go(n.id)} />
            </View>
          ),
        )}
      </Sheet>

      <Sheet
        visible={sheet === 'filters'}
        onClose={() => setSheet(null)}
        title={t('m.tasks.filters')}
        footer={
          <View style={{ ...rtl.row, gap: 10 }}>
            <Button title={t('m.tasks.clearFilters')} variant="outline" style={{ flex: 1 }} onPress={() => setFilters({})} />
            <Button title={t('m.tasks.apply')} style={{ flex: 1 }} onPress={() => setSheet(null)} />
          </View>
        }
      >
        {pickable.map((col) => (
          <View key={col.field} style={{ marginBottom: 16 }}>
            <T variant="label" muted style={{ marginBottom: 8 }}>
              {col.label}
            </T>
            <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
              {col.options!.map((o) => (
                <Pill key={o.key} size="sm" label={o.label} selected={!!filters[col.field]?.includes(o.key)} onPress={() => toggle(col.field, o.key)} />
              ))}
            </View>
          </View>
        ))}
      </Sheet>
    </View>
  );
}
