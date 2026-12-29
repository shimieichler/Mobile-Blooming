import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Badge, Button, Card, Divider, KV, ListSkeleton, SectionHeader, T } from '@/src/components/ui';
import { useTheme } from '@/src/theme/ThemeProvider';
import { dateTime } from '@/src/i18n/format';
import { openUrl, telUrl } from '@/src/utils/phone';
import type { Column, Page, PlatformRow, RowCtx, ViewNode } from './api';
import { WorkBar } from '@/src/work/WorkBar';
import { CreateModal } from './CreateModal';
import { canEdit } from './EditField';
import { useCanWork, useMaking, useRows } from './hooks';
import { useOpenRow } from './open';
import { RowItem, toneOf } from './RowItem';
import { cellOf, isBlank, levelOf, readable, reasonsOf, refsOf, rowOf, shownColumns, tonedOf, wordsOf } from './values';

const fieldsOf = (n: ViewNode): string[] => (Array.isArray(n.settings.fields) ? (n.settings.fields as string[]) : n.settings.panel === 'links' ? ['links'] : []);
const REFS_SHOWN = 5;
const e164 = (number: string) => telUrl(number.startsWith('+') ? number : '+' + number.replace(/\D/g, ''));

/** Two short facts stand side by side; a longer one keeps the whole line (as on the web). */
const SHORT = 18;
const isShort = (column: Column, value: unknown, words: string) => {
  if (refsOf(value).length) return false;
  if (['date', 'money'].includes(column.type)) return true;
  return column.type !== 'datetime' && column.type !== 'phone' && !Array.isArray(value) && words.length <= SHORT;
};
/** The fields of a card, each its name over its value. */
function Facts({ columns, row, onEdit }: { columns: Column[]; row: PlatformRow; onEdit?: (column: Column) => void }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, flexWrap: 'wrap', rowGap: 12 }}>
      {columns.map((x) => {
        const value = cellOf(row, x.field);
        const words = wordsOf(x, value, { t, lang });
        if (refsOf(value).length) return <View key={x.field} style={{ width: '100%' }}><Field column={x} row={row} /></View>;
        const edit = onEdit && canEdit(x, row) ? () => onEdit(x) : undefined;
        const dial = !edit && x.type === 'phone' && typeof value === 'string' && value ? () => void openUrl(e164(value)) : undefined;
        const press = edit ?? dial;
        return (
          <Pressable key={x.field} onPress={press} disabled={!press} accessibilityRole={press ? 'button' : undefined} accessibilityLabel={edit ? `${t('m.form.edit')}: ${x.label}` : undefined} style={({ pressed }) => ({ width: isShort(x, value, words) ? '50%' : '100%', ...rtl.padding({ end: 10 }), opacity: pressed ? 0.6 : 1 })}>
            <View style={{ ...rtl.row, alignItems: 'center', gap: 5 }}>
              <T variant="caption" muted numberOfLines={1} style={{ flexShrink: 1 }}>
                {x.label}
              </T>
              {edit ? <Pencil size={11} color={c.textMuted} /> : null}
            </View>
            <T color={dial ? (c.isDark ? c.primary : c.primaryPressed) : undefined}>{words}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One field: its name, and its value; a linked record opens, a phone number dials. */
function Field({ column, row, onEdit }: { column: Column; row: PlatformRow; onEdit?: (column: Column) => void }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const openRow = useOpenRow();
  const [all, setAll] = useState(false);
  const value = cellOf(row, column.field);
  const refs = refsOf(value);
  if (refs.length) {
    return (
      <View style={{ ...rtl.row, paddingVertical: 10, gap: 12 }}>
        <T variant="small" muted style={{ width: 110 }}>
          {column.label}
        </T>
        <View style={{ flex: 1, gap: 8 }}>
          {(all ? refs : refs.slice(0, REFS_SHOWN)).map((ref) => {
            const open = openRow(ref);
            return (
              <Pressable key={ref.id} onPress={open ?? undefined} disabled={!open} accessibilityRole={open ? 'link' : undefined} hitSlop={6}>
                <T color={open ? (c.isDark ? c.primary : c.primaryPressed) : undefined}>{ref.title}</T>
              </Pressable>
            );
          })}
          {!all && refs.length > REFS_SHOWN ? (
            <Pressable onPress={() => setAll(true)} accessibilityRole="button" hitSlop={6}>
              <T variant="small" muted>
                {t('m.list.more')}
              </T>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }
  if (onEdit && canEdit(column, row)) {
    return (
      <Pressable onPress={() => onEdit(column)} accessibilityRole="button" accessibilityLabel={`${t('m.form.edit')}: ${column.label}`} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
        <KV label={column.label} value={wordsOf(column, value, { t, lang })} trailing={<Pencil size={15} color={c.textMuted} />} />
      </Pressable>
    );
  }
  const dial = column.type === 'phone' && typeof value === 'string' && value ? () => void openUrl(e164(value)) : undefined;
  return <KV label={column.label} value={wordsOf(column, value, { t, lang })} onPress={dial} />;
}

/** The record's cards, each with the fields the platform puts on it. Empty fields stay visible. */
export function RecordCards({ page, id, omit = [], onEdit }: { page: Page; id: string; omit?: string[]; onEdit?: (column: Column) => void }) {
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
          <Facts columns={stats.flatMap((g) => g.columns)} row={row} onEdit={onEdit} />
        </Card>
      ) : null}
      {groups.filter((g) => g.n.slot !== 'stats').map(({ n, columns }) => (
        <View key={n.id}>
          <SectionHeader title={n.label} style={{ paddingHorizontal: 0, marginTop: 6 }} />
          <Card>
            <Facts columns={columns} row={row} onEdit={onEdit} />
          </Card>
        </View>
      ))}
    </>
  );
}

const isInset = (n: ViewNode) => n.list !== null && typeof n.settings.list !== 'string' && ['cards', 'table'].includes(n.display.renderer);

/** A related record drawn inside the page (a call's owner, its house, the last contact): its filled fields. */
function Inset({ node, ctx }: { node: ViewNode; ctx: RowCtx }) {
  const { t } = useTranslation();
  const { lang } = useTheme();
  const openRow = useOpenRow();
  const answer = useRows({ list: node.viewId, ctx }).data?.pages[0];
  if (!answer) return null;
  const limit = typeof node.settings.limit === 'number' ? node.settings.limit : answer.rows.length;
  const rows = answer.rows.slice(0, limit).map((row) => ({ row, columns: shownColumns(answer).filter((x) => !isBlank(cellOf(row, x.field))) })).filter((r) => r.columns.length);
  if (!rows.length) return null;
  return (
    <View>
      <SectionHeader title={node.label} style={{ paddingHorizontal: 0, marginTop: 6 }} />
      <Card>
        {rows.map(({ row, columns }, i) => {
          const [first, ...rest] = columns as [Column, ...Column[]];
          const linked = refsOf(cellOf(row, first.field)).length > 0;
          return (
            <View key={row.id}>
              {i ? <Divider /> : null}
              {linked ? <Field column={first} row={row} /> : <KV label={first.label} value={wordsOf(first, cellOf(row, first.field), { t, lang })} onPress={openRow({ type: answer.view.entity, id: row.id }) ?? undefined} />}
              {rest.map((x) => (
                <Field key={x.field} column={x} row={row} />
              ))}
            </View>
          );
        })}
      </Card>
    </View>
  );
}
export const RecordInsets = ({ page, ctx }: { page: Page; ctx: RowCtx }) => page.view.children.filter(isInset).map((n) => <Inset key={n.id} node={n} ctx={ctx} />);

/** A record's name, status and why it matters, as its header is set to show them. */
export function RecordHeading({ page, id, edit, children }: { page: Page; id: string; /** The pencil beside the name. */ edit?: React.ReactNode; /** What stands in for the status pill (a stage to move). */ children?: React.ReactNode }) {
  const { lang, rtl } = useTheme();
  const words = useHeaderWords(page, id);
  const row = rowOf(page, id);
  const { status, status_pill, chips, chips_max } = page.view.settings;
  const badge = row && status_pill !== false && typeof status === 'string' ? tonedOf(cellOf(row, status)) : null;
  const why = row && Array.isArray(chips) ? cellOf(row, String(chips[0])) : null;
  const level = levelOf(why, lang);
  const reasons = reasonsOf(why, lang, typeof chips_max === 'number' ? chips_max : 2);
  const eyebrow = words('eyebrow', ' · ');
  const subtitle = words('subtitle', ', ');
  return (
    <View style={{ gap: 6, paddingTop: 4 }}>
      {eyebrow ? (
        <T variant="label" muted>
          {eyebrow}
        </T>
      ) : null}
      <View style={{ ...rtl.row, alignItems: 'center', gap: 6 }}>
        <T variant="title" style={{ flex: 1 }}>
          {words('title', ' ') || page.view.label}
        </T>
        {edit}
      </View>
      {subtitle ? <T muted>{subtitle}</T> : null}
      {children}
      {(badge && !children) || level || reasons.length ? (
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 6 }}>
          {badge && !children ? <Badge label={badge.label} tone={toneOf(badge.tone)} /> : null}
          {level ? <Badge label={level.words} tone={toneOf(level.tone)} /> : null}
          {reasons.map((r) => (
            <Badge key={r} label={r} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export type RecordTab = { key: string; label: string; lists: ViewNode[]; count?: number };
const TIMELINE = 'events.timeline';
/** What the record has one of (a deal's buyer, seller, house): cards beside the page on the web, over the tabs here. */
const isLinked = (n: ViewNode) => n.slot === 'cards' && typeof n.settings.list === 'string' && n.settings.list !== TIMELINE;
export const LinkedLists = ({ page, ctx }: { page: Page; ctx: RowCtx }) => page.view.children.filter(isLinked).map((n) => <RecordList key={n.id} node={n} ctx={ctx} titled />);
/** The record's tabs that hold lists. One the platform hides when empty is left out while it is. */
export function recordTabs(page: Page): RecordTab[] {
  const tabs: RecordTab[] = [];
  for (const n of page.view.children) {
    if (typeof n.settings.list !== 'string' || isLinked(n)) continue;
    const count = page.counts.answer.nodes.find((x) => x.id === n.id)?.value;
    if (n.settings.hide_empty === true && count === 0) continue;
    const key = typeof n.settings.tab === 'string' ? n.settings.tab : n.id;
    const same = tabs.find((x) => x.key === key);
    if (same) same.lists.push(n);
    else tabs.push({ key, label: n.label, lists: [n], ...(typeof count === 'number' ? { count } : {}) });
  }
  return tabs;
}

type Said = { value: unknown; words?: string[]; hidden?: number };
type EventParts = { type: { label: string }; at: string; actor: { label: string } | null; source: { label: string }; rule: { label: string } | null; changes: { field: { key: string; label: string; type: string }; old: Said; new: Said }[] };
/** What happened to a record, newest first: one small raised card each, in the platform's own words. */
export function Activity({ rows, more, loading }: { rows: PlatformRow[]; more?: () => void; loading?: boolean }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const said = (v: Said, type: string) => (v.words?.length ? v.words.join(', ') : isBlank(v.value) ? '' : wordsOf({ type }, v.value, { t, lang }));
  return (
    <View style={{ gap: 8 }}>
      {rows.map((r) => {
        const p = r.extras?.parts as EventParts | undefined;
        if (!p?.type) return null;
        return (
          <View key={r.id} style={{ ...c.depth.row, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 4 }}>
            <T variant="small" style={{ fontWeight: '600' }}>
              {p.type.label}
            </T>
            {p.changes.map((x) => {
              const was = said(x.old, x.field.type);
              return (
                <T key={x.field.key} variant="small">
                  <T variant="small" muted>
                    {x.field.label}:{' '}
                  </T>
                  {was ? <T variant="small" muted style={{ textDecorationLine: 'line-through' }}>{was}</T> : null}
                  {was ? (rtl.isRTL ? ' ← ' : ' → ') : null}
                  {said(x.new, x.field.type) || '—'}
                </T>
              );
            })}
            <View style={{ ...rtl.row, justifyContent: 'space-between', gap: 8 }}>
              <T variant="caption" muted>
                {p.actor?.label ?? p.rule?.label ?? p.source.label}
              </T>
              <T variant="caption" muted tabular>
                {dateTime(readable(p.at), lang)}
              </T>
            </View>
          </View>
        );
      })}
      {more ? <Button title={t('m.list.more')} variant="ghost" loading={loading} onPress={more} /> : null}
    </View>
  );
}

/** A list inside a record (its tasks, its deals), with the list's own name. */
export function RecordList({ node, ctx, titled }: { node: ViewNode; ctx: RowCtx; titled: boolean }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const openRow = useOpenRow();
  const canWork = useCanWork();
  const ask = { list: node.settings.list as string, ctx };
  const rows = useRows(ask);
  const answer = rows.data?.pages[0];
  const make = useMaking(node, answer);
  const [making, setMaking] = useState(false);
  const items = rows.data?.pages.flatMap((p) => p.rows) ?? [];
  if (node.settings.hide_empty === true && answer && items.length === 0) return null;
  return (
    <View>
      {titled && answer ? <SectionHeader title={answer.view.label} style={{ paddingHorizontal: 0, marginTop: 6 }} /> : null}
      {make?.entity === 'record' && answer ? (
        <>
          <Button title={t('m.form.newOf', { label: make.create.singular })} variant="secondary" size="sm" icon={<Plus size={16} color={c.primary} />} style={{ marginBottom: 10 }} onPress={() => setMaking(true)} />
          <CreateModal visible={making} making={make} answer={answer} ctx={ctx} onClose={() => setMaking(false)} />
        </>
      ) : null}
      {rows.isLoading ? (
        <ListSkeleton rows={2} />
      ) : !answer ? (
        <Button title={t('common.retry')} variant="secondary" onPress={() => void rows.refetch()} />
      ) : (
        ask.list === TIMELINE && items.length ? (
          <Activity rows={items} more={rows.hasNextPage ? () => void rows.fetchNextPage() : undefined} loading={rows.isFetchingNextPage} />
        ) : <Card padded={false}>
          {items.length === 0 ? (
            <T muted variant="small" style={{ padding: 16 }}>
              {(typeof node.settings.empty === 'string' && node.settings.empty) || answer.emptyText || t('m.list.empty')}
            </T>
          ) : (
            items.map((r, i) => (
              <View key={r.id}>
                {i ? <Divider /> : null}
                <RowItem flat row={r} answer={answer} onPress={openRow({ type: answer.view.entity, id: r.id })} />
              </View>
            ))
          )}
          {rows.hasNextPage ? <Button title={t('m.list.more')} variant="ghost" loading={rows.isFetchingNextPage} onPress={() => void rows.fetchNextPage()} /> : null}
          {canWork(node) && items.length ? <WorkBar request={ask} answer={answer} name={node.label} known={items.map((r) => r.id)} /> : null}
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
