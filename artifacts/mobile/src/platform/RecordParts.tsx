import React from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { Button, Card, Divider, KV, ListSkeleton, SectionHeader, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { openUrl, telUrl } from '@/src/utils/phone';
import type { Column, Page, PlatformRow, RowCtx, ViewNode } from './api';
import { useRows } from './hooks';
import { useOpenRow } from './open';
import { RowItem } from './RowItem';
import { cellOf, isBlank, refsOf, rowOf, wordsOf } from './values';

const fieldsOf = (n: ViewNode): string[] => (Array.isArray(n.settings.fields) ? (n.settings.fields as string[]) : []);
const e164 = (number: string) => telUrl(number.startsWith('+') ? number : '+' + number.replace(/\D/g, ''));

/** One field: its name, and its value; a linked record opens, a phone number dials. */
function Field({ column, row }: { column: Column; row: PlatformRow }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const openRow = useOpenRow();
  const value = cellOf(row, column.field);
  const refs = refsOf(value);
  if (refs.length) {
    return (
      <View style={{ ...rtl.row, paddingVertical: 10, gap: 12 }}>
        <T variant="small" muted style={{ width: 110 }}>
          {column.label}
        </T>
        <View style={{ flex: 1, gap: 8 }}>
          {refs.map((ref) => {
            const open = openRow(ref);
            return (
              <Pressable key={ref.id} onPress={open ?? undefined} disabled={!open} accessibilityRole={open ? 'link' : undefined} hitSlop={6}>
                <T color={open ? (c.isDark ? c.primary : c.primaryPressed) : undefined}>{ref.title}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  }
  const dial = column.type === 'phone' && typeof value === 'string' && value ? () => void openUrl(e164(value)) : undefined;
  return <KV label={column.label} value={wordsOf(column, value, { t, lang })} onPress={dial} />;
}

/** The record's cards, each with the fields the platform puts on it. Empty fields stay visible. */
export function RecordCards({ page, id, omit = [] }: { page: Page; id: string; omit?: string[] }) {
  const answer = page.rows?.answer;
  const row = rowOf(page, id);
  if (!answer || !row) return null;
  const groups = page.view.children.map((n) => ({ n, columns: fieldsOf(n).filter((f) => !omit.includes(f)).flatMap((f) => answer.columns.find((x) => x.field === f) ?? []) })).filter((g) => g.columns.length);
  // The big numbers are one field each; together they make one card.
  const stats = groups.filter((g) => g.n.slot === 'stats');
  return (
    <>
      {stats.length ? (
        <Card>
          {stats.flatMap((g) => g.columns.map((x) => <Field key={x.field} column={x} row={row} />))}
        </Card>
      ) : null}
      {groups.filter((g) => g.n.slot !== 'stats').map(({ n, columns }) => (
        <View key={n.id}>
          <SectionHeader title={n.label} style={{ paddingHorizontal: 0, marginTop: 6 }} />
          <Card>
            {columns.map((x) => (
              <Field key={x.field} column={x} row={row} />
            ))}
          </Card>
        </View>
      ))}
    </>
  );
}

export type RecordTab = { key: string; label: string; lists: ViewNode[]; count?: number };
/** The record's tabs that hold lists. One the platform hides when empty is left out while it is. */
export function recordTabs(page: Page): RecordTab[] {
  const tabs: RecordTab[] = [];
  for (const n of page.view.children) {
    if (typeof n.settings.list !== 'string') continue;
    const count = page.counts.answer.nodes.find((x) => x.id === n.id)?.value;
    if (n.settings.hide_empty === true && count === 0) continue;
    const key = typeof n.settings.tab === 'string' ? n.settings.tab : n.id;
    const same = tabs.find((x) => x.key === key);
    if (same) same.lists.push(n);
    else tabs.push({ key, label: n.label, lists: [n], ...(typeof count === 'number' ? { count } : {}) });
  }
  return tabs;
}

/** A list inside a record (its tasks, its deals), with the list's own name. */
export function RecordList({ node, ctx, titled }: { node: ViewNode; ctx: RowCtx; titled: boolean }) {
  const { t } = useTranslation();
  const openRow = useOpenRow();
  const rows = useRows({ list: node.settings.list as string, ctx });
  const answer = rows.data?.pages[0];
  const items = rows.data?.pages.flatMap((p) => p.rows) ?? [];
  if (node.settings.hide_empty === true && answer && items.length === 0) return null;
  return (
    <View>
      {titled && answer ? <SectionHeader title={answer.view.label} style={{ paddingHorizontal: 0, marginTop: 6 }} /> : null}
      {rows.isLoading ? (
        <ListSkeleton rows={2} />
      ) : !answer ? (
        <Button title={t('common.retry')} variant="secondary" onPress={() => void rows.refetch()} />
      ) : (
        <Card padded={false} style={{ overflow: 'hidden' }}>
          {items.length === 0 ? (
            <T muted variant="small" style={{ padding: 16 }}>
              {(typeof node.settings.empty === 'string' && node.settings.empty) || answer.emptyText || t('m.list.empty')}
            </T>
          ) : (
            items.map((r, i) => (
              <View key={r.id}>
                {i ? <Divider /> : null}
                <RowItem row={r} answer={answer} onPress={openRow({ type: answer.view.entity, id: r.id })} />
              </View>
            ))
          )}
          {rows.hasNextPage ? <Button title={t('m.list.more')} variant="ghost" loading={rows.isFetchingNextPage} onPress={() => void rows.fetchNextPage()} /> : null}
        </Card>
      )}
    </View>
  );
}

/** The words of a header setting (title, eyebrow, subtitle): the fields it names, those with a value. */
export function useHeaderWords(page: Page | undefined, id: string): (setting: string, joint: string) => string {
  const { t } = useTranslation();
  const { lang } = useTheme();
  const answer = page?.rows?.answer;
  const row = rowOf(page, id);
  return (setting, joint) => {
    const named = page?.view.settings[setting];
    if (!answer || !row || !named) return '';
    return (Array.isArray(named) ? named : [named]).flatMap((f) => {
      const column = answer.columns.find((x) => x.field === f);
      const value = column && cellOf(row, column.field);
      return column && !isBlank(value) ? [wordsOf(column, value, { t, lang })] : [];
    }).join(joint);
  };
}
