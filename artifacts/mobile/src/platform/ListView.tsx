import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { ChevronDown, Inbox, ListTree, Plus, Search, SlidersHorizontal } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, View } from 'react-native';
import { Button, Divider, EmptyState, ErrorState, HScroll, IconButton, Input, ListSkeleton, Pill, Sheet, SheetOption, T } from '@/src/components/ui';
import { useDebounced } from '@/src/features/useDebounced';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { OpenRuns, WORK_BUTTONS_HEIGHT, WorkButtons } from '@/src/work/WorkBar';
import type { Column, FilterRow, Page, PlatformRow, RowsAnswer, RowsRequest } from './api';
import { CalendarView } from './CalendarView';
import { CreateModal } from './CreateModal';
import { DataIcon } from './DataIcon';
import { canEdit, EditField } from './EditField';
import { afterSheet } from './FormModal';
import { useCanWork, useMaking, usePage, useRows } from './hooks';
import { useOpenRow } from './open';
import { RowItem } from './RowItem';
import { cellOf, wordsOf } from './values';

type Filters = Record<string, string[]>;
const HEADING = 'heading';
/** The filters a phone sheet can offer: a field with a short list of choices, matched as "is any of". */
const PICKS = 'in';
const canPick = (c: Column) => c.filterable && !!c.options?.length && c.operators.some((o) => o.op === PICKS);

/** The open list's name, for a header that sits outside the list. */
export function pageTitle(page: Page | undefined): string | undefined {
  return page?.rows?.answer.view.label ?? page?.view.label;
}

type Props = {
  /** The list to start on, when not the page's own. */
  open?: string;
  /** Narrows the list, whatever else is picked; such a page has one list, no counts and no work mode. */
  within?: FilterRow[];
  /** What an empty list says, when not the platform's words. */
  emptyText?: string;
  /** Draws a row its own way. */
  renderRow?: (row: PlatformRow, answer: RowsAnswer, onPress: (() => void) | null) => React.ReactElement;
  header: (title: string | undefined, count: number | undefined) => React.ReactNode;
  bottomInset: number;
  /** Leaves out work mode and its floating buttons, on a page with a button of its own there. */
  noWork?: boolean;
  onLongPress?: (row: PlatformRow) => void;
} & ({ path: string } | { /** A list no menu page holds. */ path?: undefined; open: string });

/** Any list page of the platform: its lists, counts, search, filters and rows, all as served for `path`. */
export function ListView({ path, open, within, emptyText, renderRow, header, bottomInset, noWork, onLongPress }: Props) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const qc = useQueryClient();
  const openRow = useOpenRow();
  const router = useRouter();
  const [making, setMaking] = useState(false);
  const [list, setList] = useState(open);
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed, 250).trim();
  const [tile, setTile] = useState<string | null>(null);
  const [filters, setFilters] = useState<Filters>({});
  const [sheet, setSheet] = useState<'sections' | 'lists' | 'filters' | null>(null);

  // A page made of several lists (My tasks, My day, My records) shows one at a time here.
  const [sectionId, setSectionId] = useState<string | null>(null);
  const [sectionList, setSectionList] = useState<string | undefined>();
  const [picked, setPicked] = useState<string[]>([]);
  // A kind with no page of its own is changed right in its list: one field at a time.
  const [changing, setChanging] = useState<{ row: PlatformRow; column?: Column } | null>(null);
  const canWork = useCanWork();

  const page = usePage(path === undefined ? { list: list ?? open! } : list ? { path, list } : { path });
  const served = page.data?.rows;
  const parts = page.data?.view.children ?? [];
  const sections = parts.filter((n) => typeof n.settings.list === 'string' && n.display.renderer !== 'count');
  const section = sections.find((n) => n.id === sectionId) ?? sections[0];
  const base: RowsRequest | undefined = !section || (!sectionList && section.settings.list === served?.request.list) ? served?.request : { list: sectionList ?? (section.settings.list as string) };
  const asServed = !!served && base === served.request;
  const tiles = within ? [] : parts.filter((n) => n.display.renderer === 'count' && (!section || (!sectionList && n.settings.list === section.settings.list)));
  const tapped = tiles.find((n) => n.id === tile);

  const chosen: FilterRow[] = [
    ...((tapped?.settings.filters as FilterRow[] | undefined) ?? []),
    ...Object.entries(filters).filter(([, v]) => v.length).map(([field, value]) => ({ field, op: PICKS, value })),
  ];
  const narrowed = !!search || chosen.length > 0;
  const asked = [...(within ?? []), ...chosen];
  const ask: RowsRequest | null = base ? { ...base, ...(search ? { search } : {}), ...(asked.length ? { filters: asked } : {}) } : null;
  const rows = useRows(ask, !narrowed && !within && asServed ? { answer: served.answer, at: page.dataUpdatedAt } : undefined);
  const answer = rows.data?.pages[0] ?? (asServed && !within ? served?.answer : undefined);
  const items = useMemo(() => rows.data?.pages.flatMap((p) => p.rows) ?? [], [rows.data]);

  const panel = (section ?? page.data?.view)?.list?.panel;
  const nodes = panel?.nodes ?? [];
  const depth = (id: string | null): number => (id ? 1 + depth(nodes.find((n) => n.id === id)?.parentId ?? null) : 0);
  const pickable = (answer?.columns ?? []).filter(canPick);
  const active = Object.values(filters).filter((v) => v.length).length;
  const reset = () => {
    setTile(null);
    setFilters({});
    setPicked([]);
  };
  const go = (id: string | undefined) => {
    if (section) setSectionList(id);
    else setList(id);
    reset();
    setSheet(null);
  };
  const openSection = (id: string) => {
    setSectionId(id);
    setSectionList(undefined);
    reset();
    setSheet(null);
  };
  const work = !within && !noWork && canWork(section ?? page.data?.view);
  const make = useMaking(section ?? page.data?.view, answer);
  const selected = work ? picked.filter((id) => items.some((r) => r.id === id)) : [];
  const pick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggle = (field: string, key: string) =>
    setFilters((f) => ({ ...f, [field]: f[field]?.includes(key) ? f[field].filter((k) => k !== key) : [...(f[field] ?? []), key] }));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['page', lang] });
    void qc.invalidateQueries({ queryKey: ['rows', lang] });
  };

  const counts = page.data?.counts.answer.nodes ?? [];
  /** Which of the page's lists is open: its section, else the list itself. Chosen in a sheet, to leave the rows the screen. */
  const chooser = within ? null : sections.length > 1 ? 'sections' : nodes.length > 1 ? 'lists' : null;
  const chooserLabel = sectionList || sections.length < 2 ? (answer?.view.label ?? section?.label ?? t('m.list.lists')) : section!.label;
  const countOf = (id: string) => counts.find((x) => x.id === id);
  const numbered = (n: { id: string; label: string }) => n.label + (typeof countOf(n.id)?.value === 'number' ? '  ' + countOf(n.id)!.value : '');
  // Scrolls away with the rows; only the page's own header stays.
  const top = (
    <View style={{ gap: 8, paddingBottom: 6 }}>
      <View style={{ ...rtl.row, gap: 8, alignItems: 'center', paddingHorizontal: spacing.lg }}>
        <Input compact value={typed} onChangeText={setTyped} onClear={() => setTyped('')} placeholder={t('m.common.search')} leading={<Search size={16} color={c.textMuted} />} containerStyle={{ flex: 1 }} returnKeyType="search" autoCorrect={false} />
        {chooser === 'sections' && nodes.length > 1 ? <IconButton size={36} label={t('m.list.lists')} icon={<ListTree size={17} color={sectionList ? c.onPrimary : c.text} />} variant={sectionList ? 'primary' : 'soft'} onPress={() => setSheet('lists')} /> : null}
        {pickable.length ? (
          <IconButton size={36} label={t('m.tasks.filters')} icon={<SlidersHorizontal size={17} color={active ? c.onPrimary : c.text} />} variant={active ? 'primary' : 'soft'} badge={active || undefined} onPress={() => setSheet('filters')} />
        ) : null}
        {make ? <IconButton size={36} label={t('m.form.new')} icon={<Plus size={18} color={c.text} />} variant="soft" onPress={() => (make.entity === 'task' ? router.push('/task/new') : setMaking(true))} /> : null}
      </View>
      {chooser || tiles.length ? (
        <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: 6 }}>
          {chooser ? (
            <Pressable onPress={() => setSheet(chooser)} accessibilityRole="button" accessibilityLabel={`${t('m.list.lists')}: ${chooserLabel}`} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 4, height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: c.primarySoft, opacity: pressed ? 0.7 : 1 })}>
              <T variant="small" color={c.primary} numberOfLines={1}>
                {chooserLabel}
              </T>
              <ChevronDown size={15} color={c.primary} />
            </Pressable>
          ) : null}
          {tiles.map((n) => {
            // A count either narrows this list or opens a list of its own.
            const narrows = n.settings.tap === 'filter';
            const on = narrows ? tile === n.id : list === n.viewId;
            const count = countOf(n.id);
            return <Pill key={n.id} size="sm" label={numbered(n)} selected={on} tone={count?.tone === 'danger' && !!count.value ? 'danger' : 'neutral'} onPress={() => (narrows ? setTile(on ? null : n.id) : go(on ? undefined : n.viewId))} style={{ height: 32, paddingHorizontal: 12 }} />;
          })}
        </HScroll>
      ) : null}
      {work ? <OpenRuns /> : null}
    </View>
  );

  const failed = page.isError && !page.data ? page : rows.isError && !rows.data ? rows : null;
  const absent = !!page.data && !served;
  const shown = failed || absent || rows.isLoading ? undefined : answer;
  const working = !!(work && ask && shown);
  const editable = (row: PlatformRow) => (shown?.columns ?? []).filter((x) => canEdit(x, row));
  const onRow = (row: PlatformRow) => {
    if (!shown) return null;
    const opened = openRow({ type: shown.view.entity, id: row.id });
    if (opened) return opened;
    const fields = editable(row);
    return fields.length ? () => setChanging({ row, ...(fields.length === 1 ? { column: fields[0] } : {}) }) : null;
  };
  return (
    <View style={{ flex: 1 }}>
      {header(pageTitle(page.data), answer?.total)}
      {shown?.display.renderer === 'calendar' && ask ? (
        // A calendar scrolls its own hours, so the search and filters stay above it.
        <>
          {top}
          <CalendarView key={JSON.stringify(ask)} request={ask} node={section ?? page.data?.view} canCreate={make?.entity === 'task'} bottomInset={bottomInset + (working ? WORK_BUTTONS_HEIGHT : 0)} />
        </>
      ) : (
        <FlatList
          data={shown ? items : []}
          keyExtractor={(r) => r.id}
          renderItem={({ item }) => renderRow ? renderRow(item, shown!, onRow(item)) : <RowItem row={item} answer={shown!} onPress={selected.length ? () => pick(item.id) : onRow(item)} onLongPress={onLongPress ? () => onLongPress(item) : work ? () => pick(item.id) : undefined} picked={selected.length ? selected.includes(item.id) : undefined} />}
          ItemSeparatorComponent={() => <Divider style={{ marginHorizontal: spacing.lg }} />}
          ListHeaderComponent={top}
          contentContainerStyle={{ paddingBottom: bottomInset + 24 + (working ? WORK_BUTTONS_HEIGHT : 0) }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={() => {
            if (rows.hasNextPage && !rows.isFetchingNextPage) void rows.fetchNextPage();
          }}
          onEndReachedThreshold={0.6}
          ListFooterComponent={
            rows.isFetchingNextPage ? (
              <ActivityIndicator color={c.primary} style={{ margin: 16 }} />
            ) : working && !onLongPress && items.length ? (
              <T variant="caption" muted style={{ textAlign: 'center', padding: 12 }}>
                {t('m.work.hint')}
              </T>
            ) : undefined
          }
          refreshControl={<RefreshControl refreshing={page.isRefetching} onRefresh={refresh} tintColor={c.primary} />}
          ListEmptyComponent={
            failed ? (
              <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void failed.refetch()} />
            ) : absent ? (
              <EmptyState icon={<Inbox size={24} color={c.primary} />} title={t('m.menu.group.coming_soon')} body={t('m.soon.body')} />
            ) : !shown ? (
              <ListSkeleton />
            ) : narrowed ? (
              <EmptyState icon={<Inbox size={24} color={c.primary} />} title={t('m.list.noMatch')} action={chosen.length ? <Button title={t('m.tasks.clearFilters')} variant="secondary" onPress={reset} /> : undefined} />
            ) : (
              <EmptyState icon={<Inbox size={24} color={c.primary} />} title={emptyText ?? shown.emptyText ?? t('m.list.empty')} />
            )
          }
        />
      )}

      {working ? (
        <WorkButtons
          request={ask!}
          answer={shown!}
          name={(narrowed && tapped?.label) || (sectionList ? shown!.view.label : (section?.label ?? shown!.view.label))}
          items={tapped?.label}
          known={items.map((r) => r.id)}
          selected={selected}
          onClear={() => setPicked([])}
          bottomInset={bottomInset}
        />
      ) : null}

      <Sheet visible={!!changing && !changing.column} onClose={() => setChanging(null)} title={t('m.form.edit')}>
        {changing
          ? editable(changing.row).map((x) => (
              <SheetOption
                key={x.field}
                label={x.label}
                sub={wordsOf(x, cellOf(changing.row, x.field), { t, lang })}
                onPress={() => {
                  const { row } = changing;
                  setChanging(null);
                  afterSheet(() => setChanging({ row, column: x }));
                }}
              />
            ))
          : null}
      </Sheet>
      {page.data && ask && shown ? <EditField page={{ ...page.data, rows: { request: ask, answer: shown } }} row={changing?.row ?? items[0]!} ctx={{ type: shown.view.entity, id: changing?.row.id ?? '' }} column={changing?.column ?? null} onClose={() => setChanging(null)} /> : null}

      <Sheet visible={sheet === 'sections'} onClose={() => setSheet(null)} title={t('m.list.lists')}>
        {sections.map((n) => (
          <SheetOption key={n.id} label={numbered(n)} selected={n.id === section?.id} onPress={() => openSection(n.id)} />
        ))}
      </Sheet>

      {make && make.entity !== 'task' && answer ? <CreateModal visible={making} making={make} answer={answer} onClose={() => setMaking(false)} /> : null}

      <Sheet visible={sheet === 'lists'} onClose={() => setSheet(null)} title={t('m.list.lists')}>
        {nodes.map((n) =>
          n.renderer === HEADING ? (
            <T key={n.id} variant="label" muted style={{ paddingHorizontal: 14, paddingTop: 14, paddingBottom: 4 }}>
              {n.label}
            </T>
          ) : (
            <View key={n.id} style={rtl.padding({ start: depth(n.parentId) * 16 })}>
              <SheetOption label={n.label} icon={n.icon ? <DataIcon name={n.icon} size={18} color={c.textMuted} /> : undefined} selected={list ? n.id === list : n.id === (sectionList ?? answer?.view.id)} onPress={() => go(n.id)} />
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
