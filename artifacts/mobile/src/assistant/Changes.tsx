/** What the Assistant prepared, for approval: every change in words (old → new), one Approve for all, and the same values open for editing first. Each change then runs as its own action, as this person. */
import { ArrowRight, Check, CheckCircle2, Pencil } from 'lucide-react-native';
import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { action } from '@/src/api/live';
import { Button, Card, T } from '@/src/components/ui';
import { canEditType, FieldEditor, type FormValue } from '@/src/platform/fields';
import { useOpenRow } from '@/src/platform/open';
import { wordsOf } from '@/src/platform/values';
import { useRefreshRecords, useRefusalWords } from '@/src/platform/writes';
import { useTheme } from '@/src/theme/ThemeProvider';
import { newId } from '@/src/utils/newId';
import type { ChangeState, Proposal } from './AssistantProvider';

type Edit = Proposal['edits'][number];
const typeOf = (e: Edit) => (e.options && e.type !== 'multi_choice' ? 'choice' : e.type);
/** A value the small form can edit; a list or a fixed one is only shown. */
const editable = (e: Edit, value: unknown) => e.path.length > 0 && typeof value !== 'object' && e.type !== 'multi_choice' && canEditType(typeOf(e));

function withValues(p: Proposal, values: unknown[]): Record<string, unknown> {
  const out = JSON.parse(JSON.stringify(p.inputs)) as Record<string, unknown>;
  p.edits.forEach((e, i) => {
    if (!e.path.length) return;
    let at = out;
    for (const k of e.path.slice(0, -1)) at = at[k] as Record<string, unknown>;
    const value = values[i];
    // An amount is sent the way it was served: digits as text, or a number.
    at[e.path[e.path.length - 1]!] = typeof e.value === 'string' && typeof value === 'number' ? String(value) : typeof e.value === 'number' && typeof value === 'string' && value !== '' ? Number(value) : value;
  });
  return out;
}

export function Changes({ proposals, state, onState }: { proposals: Proposal[]; state: ChangeState; onState: (s: ChangeState) => void }) {
  const { t } = useTranslation();
  const { c, lang, mirror, rtl } = useTheme();
  const openRow = useOpenRow();
  const refresh = useRefreshRecords();
  const refusal = useRefusalWords();
  const [values, setValues] = useState(() => proposals.map((p) => p.edits.map((e) => e.value)));
  // A key per change is kept, so approving again after a failure never makes a second row.
  const [keys] = useState(() => proposals.map(() => newId()));
  const [done, setDone] = useState<string[]>([]);
  const [bad, setBad] = useState<string[]>([]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shown = (e: Edit, value: unknown) => {
    if (value === null || value === undefined || value === '') return '—';
    if (e.options) return (Array.isArray(value) ? value : [value]).map((v) => e.options!.find((o) => o.key === v)?.label ?? String(v)).join(', ');
    return wordsOf({ type: e.type }, value, { t, lang });
  };
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setEditing(false);
    setError(null);
    try {
      for (const [i, p] of proposals.entries()) {
        const key = keys[i]!;
        if (done.includes(key)) continue;
        await action(p.action, withValues(p, values[i]!), { source: 'ai', reason: p.reason }, undefined, key);
        setDone((d) => [...d, key]);
      }
      onState('saved');
    } catch (e) {
      setError(refusal(e) || t('m.ask.saveFailed'));
    } finally {
      setBusy(false);
      refresh();
    }
  };
  if (state === 'dropped')
    return (
      <T variant="small" muted>
        {t('assistant.dropped')}
      </T>
    );
  return (
    <Card style={{ gap: 14 }}>
      {proposals.map((p, i) => {
        const saved = state === 'saved' || done.includes(keys[i]!);
        const about = p.about.filter((a) => a && a !== p.title);
        const open = saved ? openRow({ type: p.kind, id: p.id }) : null;
        return (
          <View key={keys[i]} style={{ gap: 6 }}>
            <View style={{ ...rtl.row, alignItems: 'flex-start', gap: 6 }}>
              {saved ? <CheckCircle2 size={18} color={c.success} style={{ marginTop: 2 }} /> : null}
              <T variant="bodyStrong" style={{ flex: 1 }}>
                {t(p.creates ? 'assistant.newRow' : 'assistant.changeRow', { kind: p.word, title: p.title })}
              </T>
            </View>
            {about.length ? (
              <T variant="small" muted>
                {t('assistant.tiedTo', { names: about.join(', ') })}
              </T>
            ) : null}
            {p.edits.map((e, j) => {
              const value = values[i]![j];
              const id = `${i}-${j}`;
              if (editing && !saved && editable(e, value))
                return (
                  <FieldEditor
                    key={id}
                    label={e.label}
                    type={typeOf(e)}
                    options={e.options ?? undefined}
                    value={(value ?? null) as FormValue}
                    onChange={(v) => setValues((all) => all.map((x, n) => (n === i ? x.map((old, m) => (m === j ? v : old)) : x)))}
                    onInvalid={(wrong) => setBad((b) => (wrong ? [...new Set([...b, id])] : b.filter((x) => x !== id)))}
                  />
                );
              const was = !p.creates && e.from !== null && e.from !== undefined && e.from !== '';
              return (
                <View key={id} style={{ ...rtl.row, flexWrap: 'wrap', alignItems: 'center', columnGap: 5 }}>
                  <T variant="small" muted>
                    {e.label}:
                  </T>
                  {was ? (
                    <T variant="small" muted style={{ textDecorationLine: 'line-through' }}>
                      {shown(e, e.from)}
                    </T>
                  ) : null}
                  {was ? <ArrowRight size={13} color={c.textMuted} style={mirror} /> : null}
                  <T variant="small" style={{ fontWeight: '600', flexShrink: 1 }}>
                    {shown(e, value)}
                  </T>
                </View>
              );
            })}
            {open ? <Button title={t('m.common.open')} size="sm" variant="secondary" onPress={open} /> : null}
          </View>
        );
      })}
      {error ? (
        <T variant="small" color={c.danger} accessibilityRole="alert">
          {error}
        </T>
      ) : null}
      {state === 'saved' ? (
        <T variant="small" style={{ fontWeight: '600' }}>
          {t('assistant.saved')}
        </T>
      ) : (
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
          <Button title={t('assistant.approve')} size="sm" loading={busy} disabled={bad.length > 0} icon={<Check size={16} color={c.onPrimary} />} onPress={() => void save()} haptic />
          {editing ? null : <Button title={t('assistant.edit')} size="sm" variant="secondary" disabled={busy} icon={<Pencil size={15} color={c.primary} />} onPress={() => setEditing(true)} />}
          {done.length ? null : <Button title={t('common.cancel')} size="sm" variant="ghost" disabled={busy} onPress={() => onState('dropped')} />}
        </View>
      )}
    </Card>
  );
}
