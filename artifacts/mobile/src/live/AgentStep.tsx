/**
 * One task with the Live Agent: a conversation by voice or typing, what it suggests, and the change to review. Neither
 * speech nor typing saves anything: only the Save button does. The same rules as the web's Live Agent.
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { randomUUID } from 'expo-crypto';
import { ArrowUp, AudioLines, Mic, MicOff, Pause, Phone, Play, RotateCcw, SkipForward } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, Switch, View, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView, useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { action, HttpError } from '@/src/api/live';
import { Button, Card, ErrorState, HScroll, IconButton, Input, ListSkeleton, Pill, SegmentedControl, Sheet, T, useToast } from '@/src/components/ui';
import { refreshAfterTask, useContact } from '@/src/features/hooks';
import { dateTime, relative } from '@/src/i18n/format';
import { FormModal } from '@/src/platform/FormModal';
import { useOfficeZone, usePage, useRows } from '@/src/platform/hooks';
import { rowOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { formatPhone, openUrl, telUrl } from '@/src/utils/phone';
import { WhenPicker } from '@/src/work/WhenPicker';
import { useNumbers, useTaskRow, WorkStep, type Dialable, type WorkTask } from '@/src/work/WorkStep';
import { allowed, futureInstant, readback, understand, type Draft, type Guidance, type Outcome } from './replies';
import type { VoiceConsent } from './AgentSession';
import type { Voice } from './voice';

type Person = { id: string; name: string; role: string; canCall: boolean; canEmail: boolean };
type Answer = { taskId: string; version: number; answer: string; contacts: Person[]; step: 'call' | 'email' | 'schedule' | 'complete' | 'outcome' | 'clarify' | 'none'; outcome?: string; email?: { subject: string; body: string } };
export type Exchange = { question: string; answer: string; spoken: string; details?: Answer };
type Mode = 'brief' | 'ask' | 'start' | 'email';
type Props = { id: string; fromSelection: boolean; voice: Voice; agreed: VoiceConsent; greeted: React.RefObject<boolean>; memory: React.RefObject<Map<string, Exchange[]>>; onSkip: () => void; onHold: (held: boolean) => void };

/** Kept with the change, so its history says it was suggested here and confirmed by the person. */
const CONFIRMED = { source: 'ai', reason: 'Live Agent proposal reviewed and confirmed by the member' } as const;
const NO_PEOPLE: Person[] = [];

function useGuidance(id: string, version: number | undefined) {
  const { lang } = useTheme();
  return useQuery({ queryKey: ['rows', lang, 'guidance', id, version], queryFn: () => action<Guidance>('work_guidance', { taskId: id }), enabled: version !== undefined, retry: false, staleTime: 0, placeholderData: keepPreviousData });
}

export function AgentStep(props: Props) {
  const { t } = useTranslation();
  const task = useTaskRow(props.id);
  const guidance = useGuidance(props.id, task.data?.version);
  const zone = useOfficeZone();
  // Without the guidance the task can still be worked, by typing and by its own buttons.
  if (task.data && zone.data && !guidance.isLoading) {
    const guide = guidance.data?.version === task.data.version ? guidance.data : null;
    return <Step {...props} task={task.data} zone={zone.data} guide={guide} />;
  }
  const failed = task.isError ? task : zone.isError ? zone : null;
  return failed ? <ErrorState title={t('common.error')} body={t('common.errorBody')} retryLabel={t('common.retry')} onRetry={() => void failed.refetch()} /> : <ListSkeleton rows={3} />;
}

function Step({ id, task, zone, guide, fromSelection, voice, agreed, greeted, memory, onSkip, onHold }: Props & { task: WorkTask; zone: string; guide: Guidance | null }) {
  const { t } = useTranslation();
  const { c, lang, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const typing = useKeyboardState((s) => s.isVisible);
  const toast = useToast();
  const qc = useQueryClient();
  const isCall = !!task.logAction;
  const shared = !!task.assignedRole;
  const talks = !!guide?.conversationReady;
  const outcomes = guide && allowed(task, 'call') ? guide.outcomes : [];

  const [tab, setTab] = useState<'conversation' | 'taskTab'>('conversation');
  const [entries, setEntries] = useState<Exchange[]>(() => memory.current.get(id) ?? []);
  const [asked, setAsked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [started, setStarted] = useState(entries.length > 1);
  const [paused, setPaused] = useState(false);
  const [consent, setConsent] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialled, setDialled] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [email, setEmail] = useState<Answer['email'] | null>(null);
  const serial = useRef(0);
  const scroller = useRef<ScrollViewInstance>(null);

  const thinking = asked !== null;
  const last = entries[entries.length - 1];
  const latest = last?.details;
  const people = entries.reduceRight<Person[]>((found, e) => (found.length ? found : (e.details?.contacts ?? NO_PEOPLE)), NO_PEOPLE);
  const micOn = voice.phase !== 'off';

  /** Adds a turn and speaks its answer. */
  const post = useCallback(
    (answer: string, question = '', details?: Answer, spoken = answer) => {
      setEntries((was) => {
        const next = [...was, { question, answer, spoken, details }].slice(-80);
        memory.current.set(id, next);
        return next;
      });
      voice.say(spoken);
    },
    [id, memory, voice],
  );
  const ask = async (mode: Mode, question: string) => {
    const mine = ++serial.current;
    setAsked(question);
    const history = entries.filter((e) => e.details).slice(-10).map((e) => ({ question: e.question.slice(0, 600), answer: e.answer.slice(0, 900) }));
    try {
      const answer = await action<Answer>('work_conversation', { taskId: id, version: task.version, question: question.slice(0, 600), mode, history });
      if (mine !== serial.current) return;
      setAsked(null);
      if (answer.email) setEmail(answer.email);
      post(answer.answer, question, answer);
    } catch (e) {
      if (mine !== serial.current) return;
      setAsked(null);
      const status = e instanceof HttpError ? e.status : 0;
      if (status === 409) refreshAfterTask(qc);
      post(t(status === 429 ? 'guide.slowDown' : status === 409 ? 'guide.changed' : 'guide.discussionError'), question);
    }
  };
  /** Anything new from the person drops an answer still on its way. */
  const hush = () => {
    serial.current++;
    setAsked(null);
    voice.interrupt();
  };

  // The agent opens each task once.
  const opened = useRef(entries.length > 0);
  useEffect(() => {
    if (opened.current) return;
    // A row skipped at once costs nothing.
    const timer = setTimeout(() => {
      if (opened.current) return;
      opened.current = true;
      if (talks) void ask('brief', '');
      else post(t(shared ? 'guide.shared' : isCall ? 'guide.briefCall' : 'guide.briefTask'));
    }, 200);
    return () => clearTimeout(timer);
  });
  useEffect(
    () => () => {
      serial.current++;
      voice.interrupt();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  // Changed somewhere else while a change waited for Save: it is thrown away, never saved over the new version.
  const [seen, setSeen] = useState(task.version);
  if (seen !== task.version) {
    setSeen(task.version);
    if (draft) setDraft(null);
  }

  // ---------- who can be called ----------
  const page = usePage({ ctx: { type: 'task', id } }).data;
  const row = rowOf(page, id);
  const dialer = page?.view.children.find((n) => n.display.renderer === 'dialer');
  const own = dialer && Array.isArray(row?.cells.call_contact) ? row.cells.call_contact.filter((x): x is string => typeof x === 'string') : [];
  const callable: Pick<Person, 'id' | 'name'>[] = own.length ? own.map((x) => ({ id: x, name: people.find((p) => p.id === x)?.name ?? '' })) : people.filter((p) => p.canCall);
  const [picked, setPicked] = useState<string | null>(null);
  const callee = callable.find((p) => p.id === picked) ?? callable[0];
  const numbers = useNumbers(id, dialer, callee?.id ?? null, !!own.length && callee?.id === own[0]);
  const placed = useRows(outcomes.length ? { list: 'calls.task', ctx: { type: 'task', id }, limit: 1 } : null).data?.pages[0]?.rows[0];
  const dial = async (n: Dialable) => {
    setCalling(false);
    voice.stop();
    serial.current++;
    setAsked(null);
    if (!(await openUrl(telUrl(n.number)))) return toast.show(t('m.call.dialerFailed'), 'error');
    setDialled(n.id);
    setStarted(true);
    if (isCall) post(t('guide.debrief'));
  };

  // ---------- proposals ----------
  const propose = (kind: Draft['kind'], question: string, more: { result?: Outcome; at?: string | null; followUp?: boolean } = {}) => {
    if (!allowed(task, kind) || (kind === 'call' && !more.result)) return post(t(shared ? 'guide.acceptFirst' : isCall ? 'guide.clarifyCall' : 'guide.clarifyTask'), question);
    const { result, followUp } = more;
    const at = result?.ends ? null : (more.at ?? null);
    setTab('conversation');
    setStarted(true);
    setDraft({ kind, result, followUp, taskId: id, version: task.version, at, note: result?.label ?? '', ownPhone: false });
    const dated = kind === 'snooze' || followUp || (!!result && !result.ends && (result.nextRequired || !!result.nextDue));
    const when = at ? t('guide.officeTime', { at: dateTime(at, lang) }) : dated ? t('guide.askTime') : '';
    const end = [when, at || !dated ? t('guide.confirmScreen') : ''].filter(Boolean).join(' ');
    const what = t(kind === 'snooze' ? 'guide.willSnooze' : kind === 'call' ? 'guide.willLog' : 'guide.willComplete', { result: result?.label });
    // An office's own result names are shown, never read out as if the agent had said them.
    post(`${what} ${end}`, question, undefined, `${kind === 'call' ? t(`guide.read_${readback(result)}`) : what} ${end}`);
  };
  const begin = (question = t('guide.begin')) => {
    if (shared) return post(t('guide.acceptFirst'), question);
    if (draft) return post(t('guide.confirmScreen'), question);
    const again = started;
    setStarted(true);
    if (talks) return void ask(again ? 'ask' : 'start', question);
    post(t(isCall ? 'guide.workingCall' : 'guide.workingTask'), question);
  };
  const discard = (question = '') => {
    setDraft(null);
    post(t('guide.discarded'), question);
  };
  const pause = () => {
    serial.current++;
    setAsked(null);
    voice.stop();
    setPaused(true);
  };
  const repeat = () => {
    if (last) voice.say(last.spoken);
  };

  const answer = (words: string) => {
    if (paused || saving) return;
    hush();
    const data: Guidance = guide ?? { today: '', tomorrow: '', outcomes: [], taskId: id, version: task.version, voiceReady: false, line: null };
    const reply = understand(words, task, data, zone, draft);
    if (!draft && /\b(?:reach out to|contact|call|phone|to) (?:cole|coal)[.!?]*$/i.test(words.trim())) return post(t('guide.cole'), words);
    const discuss = reply.kind === 'why' || reply.kind === 'unclear' || (reply.kind === 'complete' && isCall) || (reply.kind === 'discard' && !draft);
    if (talks && discuss) return void ask('ask', words);
    switch (reply.kind) {
      case 'repeat':
        return repeat();
      case 'pause':
        return pause();
      case 'skip':
        return onSkip();
      case 'resume':
      case 'begin':
        return begin(words);
      case 'why':
        return post(`${reason}. ${t('guide.whyScreen')}`, words);
      case 'discard':
        return discard(words);
      case 'confirm':
        return post(t(draft ? 'guide.confirmScreen' : 'guide.report'), words);
      case 'noAttempt':
        setDraft(null);
        return post(t(isCall ? 'guide.noAttempt' : 'guide.notYet'), words);
      case 'snooze':
        return propose('snooze', words, { at: futureInstant(reply.wall, zone) });
      case 'call':
        return propose('call', words, { result: reply.result, at: futureInstant(reply.wall, zone) });
      case 'complete':
        return propose('complete', words);
      case 'date':
        if (draft) return propose(draft.kind, words, { result: draft.result, followUp: draft.followUp, at: futureInstant(reply.wall, zone) });
        break;
      default:
        break;
    }
    post(t(shared ? 'guide.acceptFirst' : isCall ? 'guide.clarifyCall' : 'guide.clarifyTask'), words);
  };

  // ---------- the only two ways to change anything: Take it, and Save ----------
  const write = async (work: () => Promise<unknown>, done: () => void) => {
    if (saving) return;
    hush();
    setSaving(true);
    try {
      await work();
      done();
    } catch (e) {
      const said = e instanceof HttpError ? Object.values(e.fields).join(' ') : '';
      const code = e instanceof HttpError ? e.code : '';
      const unsure = !(e instanceof HttpError) || e.status >= 500;
      setDraft(null);
      post(t(unsure ? 'guide.uncertain' : code === 'needs_approval' ? 'guide.pending' : code === 'version_conflict' ? 'guide.conflict' : 'guide.refused') + (said && !unsure ? ' ' + said : ''));
    } finally {
      setSaving(false);
      refreshAfterTask(qc);
      void qc.invalidateQueries({ queryKey: ['comms'] });
    }
  };
  const claim = () => {
    // A shared task leaves its list once it is mine; it stays on screen until it is finished.
    onHold(true);
    void write(
      () => action('claim_task', { taskId: id, version: task.version }, CONFIRMED).catch((e) => {
        onHold(false);
        throw e;
      }),
      () => {
        setStarted(true);
        post(t('guide.claimed'));
      },
    );
  };
  const save = () => {
    if (!draft || draft.version !== task.version) return;
    const { kind, at, result, note, followUp } = draft;
    const base = { taskId: id, version: task.version };
    const run = () => {
      if (kind === 'snooze') return action('snooze_task', { ...base, until: at }, CONFIRMED);
      if (kind === 'complete') return action('complete_task', { ...base, ...(followUp && at ? { followUpAt: at, followUpTaskId: randomUUID() } : {}) }, CONFIRMED);
      const phone = dialled ?? (placed && typeof placed.cells.phone === 'string' ? placed.cells.phone : numbers.list[0]?.id);
      return action(task.logAction!, { ...base, finish: true, resultKey: result!.key, ...(!dialled && placed ? { callId: placed.id } : {}), ...(phone ? { phoneId: phone } : {}), ...(note.trim() ? { notes: note.trim() } : {}), ...(at ? { next: { due: at } } : {}) }, CONFIRMED);
    };
    void write(run, () => {
      onHold(false);
      setDraft(null);
      toast.show(t(kind === 'snooze' ? 'tasks.snoozedToast' : 'tasks.completedToast'), 'success');
    });
  };

  const reason = task.dueAt ? relative(task.dueAt, lang) : t(fromSelection ? 'guide.selected' : 'guide.listOrder');
  const speakable = !paused && !saving && !typed.trim() && !thinking;
  // What was said is answered by the task on screen, as it stands now.
  useEffect(() => {
    voice.turn.current = { key: speakable ? `${id}:${task.version}:${entries.length}` : '', taskId: id, receive: answer, pause: () => setPaused(true) };
  });
  // Talking is how the page opens. The first time, it asks before the microphone is used.
  useEffect(() => {
    if (greeted.current || agreed.yes === undefined || !guide?.voiceReady) return;
    greeted.current = true;
    if (agreed.yes) voice.start(last?.spoken ?? '');
    else setConsent(true);
  });
  useEffect(() => {
    scroller.current?.scrollToEnd({ animated: true });
  }, [entries.length, asked, voice.caption, draft]);

  const state = paused ? t('guide.paused') : thinking ? t('guide.thinkingShort') : t(`guide.${voice.phase}`);
  const step = latest?.step;
  const proposed = step === 'outcome' ? outcomes.find((o) => o.key === latest?.outcome) : undefined;
  const chip = (key: string, label: string, onPress: () => void, best = false) => <Button key={key} title={label} size="sm" variant={best ? 'raised' : 'outline'} onPress={onPress} />;
  const tap = (run: () => void) => () => {
    hush();
    run();
  };
  const chips = [
    ...(shared ? (allowed(task, 'claim') ? [chip('claim', t('guide.claim'), claim, true)] : []) : !started ? [chip('begin', t('guide.begin'), tap(() => begin()), true)] : []),
    ...(proposed ? [chip('proposed', proposed.label, tap(() => propose('call', '', { result: proposed, at: proposed.nextDue })), true)] : []),
    ...(!shared && callable.length ? [chip('call', t('guide.callNow'), tap(() => setCalling(true)), step === 'call')] : []),
    ...(talks ? [chip('email', t('guide.draftEmail'), tap(() => (email ? setEmail({ ...email }) : void ask('email', t('guide.draftEmail')))), step === 'email')] : []),
    ...(allowed(task, 'complete') ? [chip('complete', t('guide.finishTask'), tap(() => propose('complete', '')), step === 'complete'), chip('follow', t('guide.follow'), tap(() => propose('complete', '', { followUp: true })), step === 'schedule')] : []),
    ...(allowed(task, 'snooze') ? [chip('snooze', t('guide.snooze'), tap(() => propose('snooze', '')))] : []),
    ...(started || dialled ? outcomes.filter((o) => o !== proposed).map((o) => chip(o.key, o.label, tap(() => propose('call', '', { result: o, at: o.nextDue })))) : []),
  ];

  const top = (
    <View style={{ paddingHorizontal: spacing.lg, paddingTop: 10, gap: 6 }}>
      <T variant="bodyStrong" numberOfLines={2}>
        {task.title}
      </T>
      <T variant="small" color={task.overdue ? c.danger : c.textMuted} numberOfLines={1}>
        {[task.parent?.title, reason, task.priority?.label].filter(Boolean).join(' · ')}
      </T>
    </View>
  );
  const tabs = <SegmentedControl value={tab} onChange={setTab} options={[{ value: 'conversation', label: t('guide.conversation') }, { value: 'taskTab', label: t('guide.taskTab') }]} />;
  if (tab === 'taskTab') {
    return (
      <View style={{ flex: 1, paddingBottom: insets.bottom + 10 }}>
        <View style={{ paddingHorizontal: spacing.lg, paddingVertical: 8 }}>{tabs}</View>
        <WorkStep entity="task" id={id} guided onSkip={onSkip} onHold={onHold} />
      </View>
    );
  }
  return (
    <KeyboardAvoidingView behavior="padding" automaticOffset style={{ flex: 1 }}>
      {top}
      <View style={{ paddingHorizontal: spacing.lg, paddingVertical: 8 }}>{tabs}</View>
      <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ padding: spacing.lg, gap: 14 }} keyboardShouldPersistTaps="handled">
        {entries.map((e, i) => (
          <View key={i} style={{ gap: 14 }}>
            {e.question ? <Bubble mine text={e.question} /> : null}
            <Bubble text={e.answer} />
          </View>
        ))}
        {asked ? <Bubble mine text={asked} /> : null}
        {thinking ? <Bubble text={t('guide.thinking')} faint /> : null}
        {voice.caption ? <Bubble mine text={voice.caption} faint /> : null}
        {draft ? <Review task={task} draft={draft} saving={saving} called={!!dialled || !!placed} onChange={setDraft} onDiscard={() => { hush(); discard(); }} onSave={save} /> : null}
      </ScrollView>

      <View style={{ borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.card, paddingTop: 10, paddingBottom: typing ? 10 : Math.max(insets.bottom - 8, 10), gap: 10 }}>
        {!draft && !paused && !thinking && !saving ? (
          <HScroll contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 8, gap: 8 }} style={{ flexGrow: 0 }} keyboardShouldPersistTaps="handled">
            {chips}
          </HScroll>
        ) : null}
        {consent && !micOn && !paused ? (
          <View style={{ marginHorizontal: spacing.lg, padding: 14, gap: 10, borderRadius: radius.card, backgroundColor: c.primarySoft }}>
            <T variant="small">{t('guide.disclosure')}</T>
            <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
              <Button
                title={t('guide.turnOn')}
                size="sm"
                variant="raised"
                onPress={() => {
                  setConsent(false);
                  agreed.agree();
                  voice.start(last?.spoken ?? '');
                }}
              />
              <Button title={t('guide.textOnly')} size="sm" variant="ghost" onPress={() => setConsent(false)} />
            </View>
          </View>
        ) : null}
        <View style={{ ...rtl.row, alignItems: 'center', paddingHorizontal: spacing.lg, gap: 6 }}>
          <Button
            title={state}
            size="md"
            variant={micOn ? 'raised' : 'raisedLight'}
            disabled={saving || paused || (!micOn && !guide?.voiceReady)}
            icon={voice.phase === 'speaking' ? <AudioLines size={18} color={c.primary} /> : micOn ? <Mic size={18} color={c.primary} /> : <MicOff size={18} color={c.primary} />}
            accessibilityLabel={`${voice.phase === 'speaking' ? t('guide.tapToStop') : t(micOn ? 'guide.turnOff' : 'guide.turnOn')}. ${state}`}
            onPress={() => (voice.phase === 'speaking' ? voice.interrupt() : micOn ? voice.stop() : agreed.yes ? voice.start(last?.spoken ?? '') : setConsent((x) => !x))}
          />
          <View style={{ flex: 1 }} />
          <IconButton label={t('guide.repeat')} icon={<RotateCcw size={18} color={c.text} />} disabled={!micOn || paused} onPress={repeat} />
          <IconButton label={t(paused ? 'guide.resume' : 'guide.pause')} icon={paused ? <Play size={20} color={c.primary} /> : <Pause size={20} color={c.text} />} onPress={() => (paused ? setPaused(false) : pause())} />
          <IconButton label={t('m.work.skip')} icon={<SkipForward size={20} color={c.text} style={mirror} />} disabled={saving} onPress={onSkip} />
        </View>
        {voice.phase === 'speaking' || paused || !guide?.voiceReady || (!micOn && voice.reason !== 'off') ? (
          <T variant="small" muted style={{ paddingHorizontal: spacing.lg }}>
            {t(voice.phase === 'speaking' ? 'guide.tapToStop' : paused ? 'guide.pausedPrompt' : !guide?.voiceReady ? 'guide.disabled' : `guide.${voice.reason}`)}
          </T>
        ) : null}
        <View style={{ ...rtl.row, alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg }}>
          <Input
            value={typed}
            onChangeText={(s) => {
              if (!typed && s) voice.interrupt();
              setTyped(s);
            }}
            editable={!paused && !saving}
            maxLength={500}
            placeholder={t('guide.reply')}
            accessibilityLabel={t('guide.reply')}
            containerStyle={{ flex: 1 }}
            returnKeyType="send"
            onSubmitEditing={() => {
              const words = typed.trim();
              setTyped('');
              if (words) answer(words);
            }}
          />
          <IconButton
            label={t('guide.send')}
            icon={<ArrowUp size={20} color={c.onPrimary} />}
            variant="primary"
            disabled={!typed.trim() || paused || saving}
            onPress={() => {
              const words = typed.trim();
              setTyped('');
              if (words) answer(words);
            }}
          />
        </View>
      </View>

      <Sheet visible={calling} onClose={() => setCalling(false)} title={t('guide.callNow')}>
        <View style={{ gap: 12, paddingBottom: 8 }}>
          {callable.length > 1 ? (
            <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
              {callable.map((p) => (
                <Pill key={p.id} label={p.name || t('guide.recipient')} selected={p.id === callee?.id} onPress={() => setPicked(p.id)} />
              ))}
            </View>
          ) : null}
          {numbers.refused ? <T color={c.danger}>{t('m.contact.dncHint')}</T> : numbers.list.length ? null : <T muted>{t('guide.noNumber')}</T>}
          {numbers.list.map((n) => (
            <Button key={n.id} title={formatPhone(n.number)} fullWidth variant="raised" icon={<Phone size={18} color={c.primary} />} onPress={() => void dial(n)} />
          ))}
        </View>
      </Sheet>
      {email ? <EmailDraft email={email} people={people.filter((p) => p.canEmail)} onChange={setEmail} onLeave={voice.stop} /> : null}
    </KeyboardAvoidingView>
  );
}

function Bubble({ text, mine = false, faint = false }: { text: string; mine?: boolean; faint?: boolean }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const end = rtl.alignStart === 'flex-start' ? 'flex-end' : 'flex-start';
  return (
    <View style={{ alignSelf: mine ? end : rtl.alignStart, maxWidth: '88%', gap: 4, opacity: faint ? 0.6 : 1 }}>
      <T variant="caption" muted>
        {t(mine ? 'guide.you' : 'guide.agent')}
      </T>
      <View style={mine ? { backgroundColor: c.primarySoft, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 } : undefined}>
        <T>{text}</T>
      </View>
    </View>
  );
}

/** What will be saved, open to correct. */
function Review({ task, draft, saving, called, onChange, onDiscard, onSave }: { task: WorkTask; draft: Draft; saving: boolean; called: boolean; onChange: (d: Draft) => void; onDiscard: () => void; onSave: () => void }) {
  const { t } = useTranslation();
  const { c, rtl } = useTheme();
  const { kind, result, at } = draft;
  const call = kind === 'call';
  const snooze = kind === 'snooze';
  const timed = snooze || !!draft.followUp || (call && !result?.ends);
  const needed = snooze || !!draft.followUp || !!result?.nextRequired || !!result?.nextDue;
  const late = !!at && Date.parse(at) <= Date.now();
  const children = !snooze && !!task.checklist?.open;
  return (
    <Card style={{ gap: 14 }}>
      <T variant="label" muted>
        {t('guide.review')}
      </T>
      <T>{t(snooze ? 'guide.willSnooze' : call ? 'guide.willLog' : 'guide.willComplete', { result: result?.label })}</T>
      {result?.ends ? <T color={c.danger}>{t('guide.terminal')}</T> : null}
      {call && !called ? (
        <View style={{ ...rtl.row, alignItems: 'center', gap: 12 }}>
          <T variant="small" style={{ flex: 1 }}>
            {t('guide.ownCall')}
          </T>
          <Switch value={draft.ownPhone} onValueChange={(ownPhone) => onChange({ ...draft, ownPhone })} trackColor={{ true: c.primaryFill }} thumbColor="#fff" accessibilityLabel={t('guide.ownCall')} />
        </View>
      ) : null}
      {call ? <Input value={draft.note} onChangeText={(note) => onChange({ ...draft, note })} multiline maxLength={10000} placeholder={t('guide.note')} accessibilityLabel={t('guide.note')} /> : null}
      {timed ? <WhenPicker label={t(snooze ? 'guide.until' : 'guide.date')} value={at} onChange={(next) => onChange({ ...draft, at: next })} presets={task.presets ?? []} /> : null}
      {children ? <T muted>{t('guide.children')}</T> : null}
      <Button
        title={t(draft.followUp ? 'guide.saveFollow' : snooze ? 'guide.confirmSnooze' : call ? 'guide.confirmCall' : 'guide.confirmDone')}
        variant="raised"
        fullWidth
        loading={saving}
        disabled={children || late || (timed && needed && !at) || (call && !called && !draft.ownPhone)}
        onPress={onSave}
      />
      <Button title={t('guide.discard')} variant="ghost" size="sm" disabled={saving} onPress={onDiscard} />
    </Card>
  );
}

/** A draft to correct, copy or open in the phone's own e-mail app. Nothing is sent from here. */
function EmailDraft({ email, people, onChange, onLeave }: { email: NonNullable<Answer['email']>; people: Person[]; onChange: (e: Answer['email'] | null) => void; onLeave: () => void }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  const [copied, setCopied] = useState(false);
  const [to, setTo] = useState<string | null>(people.length === 1 ? people[0]!.id : null);
  const contact = useContact(to ?? '').data?.contact;
  const address = contact && contact.id === to && !contact.preferences.doNotContact ? contact.emails[0] : undefined;
  const set = (part: Partial<typeof email>) => {
    setCopied(false);
    onChange({ ...email, ...part });
  };
  const open = () => {
    if (!address) return;
    onLeave();
    void openUrl(`mailto:${encodeURIComponent(address)}?subject=${encodeURIComponent(email.subject.replace(/[\r\n]/g, ' '))}&body=${encodeURIComponent(email.body)}`);
  };
  return (
    <FormModal visible title={t('guide.draftEmail')} hint={t('guide.draftOnly')} saveLabel={t('guide.openEmail')} saving={false} disabled={!address} onSave={open} onClose={() => onChange(null)}>
      {people.length ? (
        <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8 }}>
          {people.map((p) => (
            <Pill key={p.id} label={[p.name, p.role].filter(Boolean).join(' · ')} selected={p.id === to} onPress={() => setTo(p.id)} />
          ))}
        </View>
      ) : null}
      {address ? <T muted>{address}</T> : null}
      <Input value={email.subject} onChangeText={(subject) => set({ subject })} placeholder={t('guide.subject')} accessibilityLabel={t('guide.subject')} maxLength={160} />
      <Input value={email.body} onChangeText={(body) => set({ body })} placeholder={t('guide.body')} accessibilityLabel={t('guide.body')} multiline maxLength={4000} />
      <Button
        title={t(copied ? 'guide.copied' : 'guide.copyDraft')}
        variant="secondary"
        onPress={() => void Clipboard.setStringAsync(`${email.subject}\n\n${email.body}`).then(() => setCopied(true))}
      />
    </FormModal>
  );
}
