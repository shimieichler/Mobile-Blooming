/**
 * What makes a record or a task important: the platform's sentences, with their numbers to change. Every word, factor
 * and limit is served; a change applies to the whole office.
 */
import { useQueryClient } from '@tanstack/react-query';
import { Pencil } from 'lucide-react-native';
import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { action } from '@/src/api/live';
import { Button, Card, Divider, EmptyState, ErrorState, ListSkeleton, SectionHeader, T, useToast } from '@/src/components/ui';
import { FormModal } from '@/src/platform/FormModal';
import { useRows } from '@/src/platform/hooks';
import { useRefusalWords } from '@/src/platform/writes';
import { useTheme } from '@/src/theme/ThemeProvider';
import { spacing } from '@/src/theme/tokens';
import { newId } from '@/src/utils/newId';

type Path = (string | number)[];
/** A served piece of a sentence: words, or the number kept at `path`. */
type Part = { text: string } | { path: Path };
type Sentence = { parts: Part[]; group?: string };
type Words = string | { en?: string; yi?: string; text?: string } | null | undefined;
type Level = { key: string; label: Words; min: number | null; position: number };
type Limits = { caps: Record<string, number>; levels: Level[] };
type Factor = { id: string; key: string; name: string; group: string; params: unknown; sentences: Sentence[]; cap: Part[]; model: string; modelVersion: number };

const at = (value: unknown, path: Path): unknown => path.reduce<unknown>((o, k) => (o as Record<string | number, unknown> | null | undefined)?.[k], value);
function setAt(value: unknown, path: Path, next: number): unknown {
  if (!path.length) return next;
  const [head, ...rest] = path;
  if (Array.isArray(value)) return value.map((v, i) => (i === head ? setAt(v, rest, next) : v));
  const o = (value ?? {}) as Record<string, unknown>;
  return { ...o, [head as string]: setAt(o[head as string], rest, next) };
}
const numberAt = (value: unknown, path: Path) => Number(at(value, path) ?? 0);
const sentence = (parts: Part[], value: unknown) => parts.map((p) => ('text' in p ? p.text : String(numberAt(value, p.path)))).join('');
const pathsOf = (sentences: Part[][]) => sentences.flatMap((parts) => parts.flatMap((p) => ('text' in p ? [] : [p.path])));

/** A number typed in its sentence; something that is not a number gives NaN, which keeps Save off. */
function NumberBox({ value, label, onChange }: { value: number; label: string; onChange: (n: number) => void }) {
  const { c, font } = useTheme();
  const [typed, setTyped] = useState(String(value));
  const bad = Number.isNaN(value);
  return (
    <TextInput
      value={typed}
      onChangeText={(s) => {
        setTyped(s);
        onChange(/^-?\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : NaN);
      }}
      keyboardType="numbers-and-punctuation"
      selectTextOnFocus
      accessibilityLabel={label}
      style={{ ...font('600'), minWidth: 64, height: 40, paddingVertical: 0, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: bad ? c.danger : c.border, backgroundColor: c.card, color: c.text, fontSize: 16, textAlign: 'center' }}
    />
  );
}

function SentenceForm({ parts, value, onChange }: { parts: Part[]; value: unknown; onChange: (path: Path, n: number) => void }) {
  const { rtl } = useTheme();
  const whole = parts.map((p) => ('text' in p ? p.text : '…')).join('');
  return (
    <View style={{ ...rtl.row, flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
      {parts.map((p, i) => ('text' in p ? p.text.trim() ? <T key={i}>{p.text.trim()}</T> : null : <NumberBox key={i} label={whole} value={numberAt(value, p.path)} onChange={(n) => onChange(p.path, n)} />))}
    </View>
  );
}

export function Score() {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const terms = useRows({ list: 'settings.score_terms', limit: 100 });
  const setting = useRows({ list: 'settings.score_caps', limit: 1 });
  const [editing, setEditing] = useState<Factor | null>(null);
  const [limiting, setLimiting] = useState(false);

  const limits = setting.data?.pages[0]?.rows[0];
  const value = (limits?.cells.value ?? null) as Limits | null;
  const factors: Factor[] = (terms.data?.pages.flatMap((p) => p.rows) ?? []).map((r) => ({
    id: r.id,
    key: String(r.cells.key ?? ''),
    name: String((r.cells.name as { text?: string } | null)?.text ?? r.cells.name ?? ''),
    group: String(r.cells.group ?? ''),
    params: r.cells.params,
    sentences: (r.cells.sentences ?? []) as Sentence[],
    cap: (r.cells.cap_sentence ?? []) as Part[],
    model: String(r.cells.model ?? ''),
    modelVersion: Number(r.cells.model_version ?? 0),
  }));
  // The served order, under each group's own limit.
  const groups: { key: string; cap: Part[]; factors: Factor[] }[] = [];
  for (const f of factors) {
    const same = groups.find((g) => g.key === f.group);
    if (same) same.factors.push(f);
    else groups.push({ key: f.group, cap: f.cap, factors: [f] });
  }
  const refresh = () => {
    void terms.refetch();
    void setting.refetch();
  };
  if (terms.isLoading || setting.isLoading) return <ListSkeleton />;
  if (terms.isError || setting.isError) return <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={refresh} />;
  if (!factors.length) return <EmptyState title={t('m.list.empty')} />;
  return (
    <>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: insets.bottom + 32 }} refreshControl={<RefreshControl refreshing={terms.isRefetching} onRefresh={refresh} tintColor={c.primary} />}>
        <T muted style={{ paddingTop: 6 }}>
          {t('m.system.scoreHint')}
        </T>
        {groups.map((g) => (
          <View key={g.key}>
            <T variant="small" muted style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
              {sentence(g.cap, value)}
            </T>
            <Card style={{ paddingVertical: 4 }}>
              {g.factors.map((f, i) => (
                <View key={f.id}>
                  {i ? <Divider /> : null}
                  <Pressable onPress={() => setEditing(f)} disabled={!pathsOf(f.sentences.map((s) => s.parts)).length} accessibilityRole="button" accessibilityLabel={`${t('m.form.edit')}: ${f.name}`} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 10, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <T variant="bodyStrong">{f.name}</T>
                      <T variant="small" muted>
                        {f.sentences.map((s) => sentence(s.parts, f.params)).join(' · ')}
                      </T>
                    </View>
                    <Pencil size={15} color={c.textMuted} />
                  </Pressable>
                </View>
              ))}
            </Card>
          </View>
        ))}
        {value ? (
          <>
            <SectionHeader title={t('m.system.levels')} style={{ paddingHorizontal: 0 }} />
            <Card style={{ gap: 10 }}>
              {inOrder(value.levels).map((l) => (
                <LevelLine key={l.key} level={l} />
              ))}
              <Button title={t('m.system.editLimits')} variant="secondary" size="sm" onPress={() => setLimiting(true)} />
            </Card>
          </>
        ) : null}
      </ScrollView>
      {editing ? <EditFactor key={editing.id} factor={editing} onClose={() => setEditing(null)} /> : null}
      {limiting && value && limits ? <EditLimits value={value} version={limits.version} caps={groups.map((g) => g.cap)} onClose={() => setLimiting(false)} /> : null}
    </>
  );
}

const inOrder = (levels: Level[]) => [...levels].sort((a, b) => a.position - b.position);
function useLevelName() {
  const { lang } = useTheme();
  return (label: Words): string => (typeof label === 'string' ? label : ((lang === 'yi' ? label?.yi : undefined) ?? label?.en ?? label?.text ?? ''));
}

function LevelLine({ level, children }: { level: Level; children?: React.ReactNode }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  const name = useLevelName();
  return (
    <View style={{ ...rtl.row, alignItems: 'center', gap: 10 }}>
      <T variant="bodyStrong" style={{ flex: 1 }}>
        {name(level.label)}
      </T>
      {children ?? (
        <T variant="small" muted style={{ flexShrink: 1 }}>
          {level.min === null ? t('m.system.lowest') : t('m.system.fromPoints', { n: level.min })}
        </T>
      )}
    </View>
  );
}

/** Every list's importance follows a saved change. */
function useSaved(onClose: () => void) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  return () => {
    for (const queryKey of [['rows'], ['page'], ['tasks']]) void qc.invalidateQueries({ queryKey });
    onClose();
    toast.show(t('m.form.saved'), 'success');
  };
}

function EditFactor({ factor, onClose }: { factor: Factor; onClose: () => void }) {
  const { t } = useTranslation();
  const { c } = useTheme();
  const words = useRefusalWords();
  const done = useSaved(onClose);
  const [params, setParams] = useState(factor.params);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A version already saved but not switched on, so pressing Save again does not make another. */
  const kept = useRef<{ id: string; of: string } | null>(null);
  const paths = pathsOf(factor.sentences.map((s) => s.parts));
  const now = JSON.stringify(params);
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      if (kept.current?.of !== now) {
        const saved = await action<{ id: string }>('save_score_model', { id: newId(), terms: [{ key: factor.key, params }], basedOn: { id: factor.model, model_version: factor.modelVersion } });
        kept.current = { id: saved.id, of: now };
      }
      await action('activate_score_model', { modelId: kept.current.id, activeId: factor.model });
      done();
    } catch (e) {
      setError(words(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <FormModal visible title={factor.name} hint={t('m.system.everyone')} error={error} saving={saving} disabled={now === JSON.stringify(factor.params) || paths.some((p) => Number.isNaN(numberAt(params, p)))} onSave={() => void save()} onClose={onClose}>
      {factor.sentences.map((s, i) => (
        <View key={i} style={{ gap: 6 }}>
          {s.group ? (
            <T variant="caption" color={c.primary}>
              {s.group}
            </T>
          ) : null}
          <SentenceForm parts={s.parts} value={params} onChange={(path, n) => setParams((was: unknown) => setAt(was, path, n))} />
        </View>
      ))}
    </FormModal>
  );
}

function EditLimits({ value, version, caps, onClose }: { value: Limits; version: number; caps: Part[][]; onClose: () => void }) {
  const { t } = useTranslation();
  const words = useRefusalWords();
  const name = useLevelName();
  const done = useSaved(onClose);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bad = pathsOf(caps).some((p) => Number.isNaN(numberAt(draft, p))) || draft.levels.some((l) => l.min !== null && Number.isNaN(l.min));
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await action('set_setting', { key: 'score', value: draft, version });
      done();
    } catch (e) {
      setError(words(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <FormModal visible title={t('m.system.editLimits')} hint={t('m.system.everyone')} error={error} saving={saving} disabled={bad || JSON.stringify(draft) === JSON.stringify(value)} onSave={() => void save()} onClose={onClose}>
      {caps.map((parts, i) => (
        <SentenceForm key={i} parts={parts} value={draft} onChange={(path, n) => setDraft((was) => setAt(was, path, n) as Limits)} />
      ))}
      <Divider />
      <T muted>{t('m.system.levelsHint')}</T>
      {inOrder(draft.levels).map((l) => (
        <LevelLine key={l.key} level={l}>
          {l.min === null ? undefined : <NumberBox label={name(l.label)} value={l.min} onChange={(n) => setDraft((was) => ({ ...was, levels: was.levels.map((x) => (x.key === l.key ? { ...x, min: n } : x)) }))} />}
        </LevelLine>
      ))}
    </FormModal>
  );
}
