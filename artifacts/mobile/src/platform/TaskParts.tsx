/** A task page's own sections, as on the web: what it is about as 3D pills (with linking), its notes, and what happened. */
import { useQuery } from '@tanstack/react-query';
import { Pencil, Plus, Search, X } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Pressable, View } from 'react-native';
import { action } from '@/src/api/live';
import { Button, Card, Input, Pill, Sheet, SheetOption, Skeleton, T, useToast } from '@/src/components/ui';
import { useDebounced } from '@/src/features/useDebounced';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius } from '@/src/theme/tokens';
import { newId } from '@/src/utils/newId';
import { fetchRows, type Column, type Page, type PlatformRow, type RowCtx } from './api';
import { canEdit, EditField } from './EditField';
import { useOpenRow } from './open';
import { RecordList } from './RecordParts';
import { cellOf, isBlank, wordsOf } from './values';
import { useRefreshRecords, useRefusalWords } from './writes';

type Kind = { role: string; list: string; label: string; kind: string; words: string | { en?: string; yi?: string } };
type LinkCell = { linkId: string; roleLabel?: string; other: { kind: string; id: string; title: string | null } };
type Parent = { type: string; id: string; title?: string | null };

export function Section({ title, action: end, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  const { rtl } = useTheme();
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ ...rtl.row, alignItems: 'center', gap: 8 }}>
        <T variant="bodyStrong" style={{ flex: 1 }}>
          {title}
        </T>
        {end}
      </View>
      {children}
    </Card>
  );
}

function LinkPill({ role, title, onOpen, onRemove }: { role?: string; title: string; onOpen: (() => void) | null; onRemove?: () => void }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  return (
    <View style={{ ...rtl.row, alignItems: 'center', gap: 6, maxWidth: '100%', borderRadius: radius.pill, ...c.depth.pill, paddingHorizontal: 13 }}>
      <Pressable onPress={onOpen ?? undefined} disabled={!onOpen} accessibilityRole="button" style={({ pressed }) => ({ flexShrink: 1, paddingVertical: 7, opacity: pressed ? 0.6 : 1 })}>
        <T variant="small" numberOfLines={1} color={c.depth.pillText} style={{ fontWeight: '600' }}>
          {role ? <T variant="small" muted>{`${role} · `}</T> : null}
          {title}
        </T>
      </Pressable>
      {onRemove ? (
        <Pressable onPress={onRemove} hitSlop={10} accessibilityRole="button" accessibilityLabel={`${t('m.task.unlink')}: ${title}`}>
          <X size={14} color={c.textMuted} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Everything the task is tied to. Linking and unlinking run the platform's own actions, which check them. */
export function TaskRelated({ page, row, ctx }: { page: Page; row: PlatformRow; ctx: RowCtx }) {
  const { t } = useTranslation();
  const { c, lang, rtl } = useTheme();
  const toast = useToast();
  const openRow = useOpenRow();
  const refresh = useRefreshRecords();
  const words = useRefusalWords();
  const [adding, setAdding] = useState(false);
  const [which, setWhich] = useState(0);
  const [typed, setTyped] = useState('');
  const search = useDebounced(typed, 250).trim();
  const node = page.view.children.find((n) => n.settings.panel === 'links');
  const kinds = (Array.isArray(node?.settings.pick) ? node.settings.pick : []) as Kind[];
  const kind = kinds[which];
  const parent = row.cells.parent as Parent | null | undefined;
  const links = (Array.isArray(row.cells.links) ? row.cells.links : []) as LinkCell[];
  const found = useQuery({
    queryKey: ['options', lang, 'link', kind?.list, search],
    queryFn: async () => {
      const answer = await fetchRows({ list: kind!.list, limit: 20, ...(search ? { search } : {}) });
      const column = answer.columns.find((x) => x.field === kind!.label);
      return answer.rows.map((r) => ({ id: r.id, label: wordsOf(column ?? { type: 'text' }, cellOf(r, kind!.label), { t, lang }) }));
    },
    enabled: adding && !!kind,
    staleTime: 30_000,
  });
  const run = async (work: () => Promise<unknown>) => {
    try {
      await work();
      toast.show(t('m.form.saved'), 'success');
    } catch (e) {
      toast.show(words(e), 'error');
    }
    refresh();
  };
  const close = () => {
    setAdding(false);
    setTyped('');
  };
  const remove = (l: LinkCell) =>
    Alert.alert(`${t('m.task.unlink')}: ${l.other.title ?? ''}`, undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('m.task.unlink'), style: 'destructive', onPress: () => void run(() => action('unlink', { id: l.linkId })) },
    ]);
  if (!parent?.id && !links.length && !kinds.length) return null;
  const nameOf = (k: Kind) => (typeof k.words === 'string' ? k.words : ((lang === 'yi' ? k.words.yi : undefined) ?? k.words.en ?? ''));
  return (
    <Section title={t('m.tasks.related')}>
      <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
        {parent?.id ? <LinkPill title={parent.title ?? '…'} onOpen={openRow({ type: parent.type, id: parent.id })} /> : null}
        {links.map((l) => (
          <LinkPill key={l.linkId} role={l.roleLabel} title={l.other.title ?? '…'} onOpen={openRow({ type: l.other.kind, id: l.other.id })} onRemove={() => remove(l)} />
        ))}
        {kinds.length ? <Button title={t('m.task.link')} size="sm" variant="primary" icon={<Plus size={15} color={c.onPrimary} />} onPress={() => setAdding(true)} /> : null}
      </View>
      <Sheet visible={adding} onClose={close} title={t('m.task.linkTo')}>
        <View style={{ gap: 12 }}>
          <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
            {kinds.map((k, i) => (
              <Pill key={k.role} size="sm" label={nameOf(k)} selected={i === which} onPress={() => setWhich(i)} />
            ))}
          </View>
          <Input value={typed} onChangeText={setTyped} onClear={() => setTyped('')} placeholder={t('m.common.search')} leading={<Search size={17} color={c.textMuted} />} autoCorrect={false} />
          <View>
            {found.isError ? (
              <Button title={t('common.retry')} variant="secondary" size="sm" onPress={() => void found.refetch()} />
            ) : !found.data ? (
              <Skeleton height={52} />
            ) : found.data.length ? (
              found.data.map((r) => (
                <SheetOption
                  key={r.id}
                  label={r.label}
                  onPress={() => {
                    close();
                    void run(() => action('link', { id: newId(), from: ctx, to: { type: kind!.kind, id: r.id }, role: kind!.role }));
                  }}
                />
              ))
            ) : (
              <T muted>{t('m.form.nothingFound')}</T>
            )}
          </View>
        </View>
      </Sheet>
    </Section>
  );
}

/** The task's notes; a tap opens them to change, where this person may. */
export function TaskNotes({ page, row, ctx }: { page: Page; row: PlatformRow; ctx: RowCtx }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const [editing, setEditing] = useState<Column | null>(null);
  const node = page.view.children.find((n) => n.slot === 'notes');
  const field = Array.isArray(node?.settings.fields) ? String(node.settings.fields[0]) : 'description';
  const column = page.rows?.answer.columns.find((x) => x.field === field);
  if (!column) return null;
  const value = cellOf(row, field);
  const edit = canEdit(column, row) ? () => setEditing(column) : undefined;
  return (
    <Section title={node?.label ?? column.label} action={edit ? <Pencil size={15} color={c.textMuted} /> : undefined}>
      <Pressable onPress={edit} disabled={!edit} accessibilityRole={edit ? 'button' : undefined} style={{ ...c.depth.field, borderRadius: 16, minHeight: 92, paddingHorizontal: 14, paddingVertical: 11 }}>
        <T muted={isBlank(value)}>{isBlank(value) ? t(edit ? 'm.task.addNotes' : 'm.list.empty') : String(value)}</T>
      </Pressable>
      <EditField page={page} row={row} ctx={ctx} column={editing} onClose={() => setEditing(null)} />
    </Section>
  );
}

/** What happened to the task: a section of its own, last on the page. */
export function TaskActivity({ page, ctx }: { page: Page; ctx: RowCtx }) {
  const { t } = useTranslation();
  const node = page.view.children.find((n) => n.settings.list === 'events.timeline');
  if (!node) return null;
  return (
    <View style={{ gap: 8, marginTop: 4 }}>
      <T variant="bodyStrong" style={{ paddingHorizontal: 4 }}>
        {t('m.task.activity')}
      </T>
      <RecordList node={node} ctx={ctx} titled={false} />
    </View>
  );
}
