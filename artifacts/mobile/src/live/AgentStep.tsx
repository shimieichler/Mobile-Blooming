/**
 * One task with the Live Agent: a conversation by voice or typing, what it suggests, and the change to review. Neither
 * speech nor typing saves anything: only the Save button does. The same rules as the web's Live Agent.
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { randomUUID } from 'expo-crypto';
import { ArrowRight, BellOff, CalendarPlus, CheckCircle2, ChevronDown, ChevronUp, Hand, Mail, Phone, RotateCcw, ScrollText, SkipForward, Tag, type LucideIcon } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, ScrollView, Switch, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { action, HttpError } from '@/src/api/live';
import { Button, Card, ErrorState, IconButton, Input, ListSkeleton, Pill, Sheet, SheetOption, T, useToast } from '@/src/components/ui';
import { refreshAfterTask, useContact } from '@/src/features/hooks';
import { dateTime, relative } from '@/src/i18n/format';
import { afterSheet, FormModal } from '@/src/platform/FormModal';
import { useOfficeZone, usePage, useRows } from '@/src/platform/hooks';
import { rowOf } from '@/src/platform/values';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius, spacing } from '@/src/theme/tokens';
import { formatPhone, openUrl, telUrl } from '@/src/utils/phone';
import { WhenPicker } from '@/src/work/WhenPicker';
import { useNumbers, useTaskRow, WorkStep, type Dialable, type WorkTask } from '@/src/work/WorkStep';
import { BackToTalking, TalkPanel, type TalkState } from './TalkPanel';
import { KeyboardRoom, TypingBar } from './TypingBar';
import { allowed, futureInstant, readback, understand, type Draft, type Guidance, type Outcome } from './replies';
import type { VoiceConsent } from './AgentSession';
import type { Voice } from './voice';

type Person = { id: string; name: string; role: string; canCall: boolean; canEmail: boolean };
type Answer = { taskId: string; version: number; answer: string; contacts: Person[]; step: 'call' | 'email' | 'schedule' | 'complete' | 'outcome' | 'clarify' | 'none'; outcome?: string; email?: { subject: string; body: string }; /** The person named for the e-mail. */ recipient?: string };
export type Exchange = { question: string; answer: string; spoken: string; details?: Answer };
type Mode = 'brief' | 'ask' | 'start' | 'email';
type Props = { id: string; fromSelection: boolean; voice: Voice; agreed: VoiceConsent; greeted: React.RefObject<boolean>; typing: [boolean, (on: boolean) => void]; memory: React.RefObject<Map<string, Exchange[]>>; onSkip: () => void; onHold: (held: boolean) => void };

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

function Step({ id, task, zone, guide, fromSelection, voice, agreed, greeted, typing: [typing, setTyping], memory, onSkip, onHold }: Props & { task: WorkTask; zone: string; guide: Guidance | null }) {
  const { t } = useTranslation();
  const { c, lang, mirror, rtl } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardState((s) => s.isVisible);
  const short = useWindowDimensions().height < 740;
  const toast = useToast();
  const qc = useQueryClient();
  const isCall = !!task.logAction;
  const shared = !!task.assignedRole;
  const talks = !!guide?.conversationReady;
  const outcomes = guide && allowed(task, 'call') ? guide.outcomes : [];

  const [details, setDetails] = useState(false);
  const [more, setMore] = useState(false);
  // Opened from the keyboard, More also holds the main action, which had no room of its own.
  const [inMore, setInMore] = useState(false);
  const [entries, setEntries] = useState<Exchange[]>(() => memory.current.get(id) ?? []);
  const [asked, setAsked] = useState<string | null>(null);
  const [typed, setTyped] = useState('');
  const [started, setStarted] = useState(entries.length > 1);
  const [consent, setConsent] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [dialled, setDialled] = useState<string | null>(null);
  const [calling, setCalling] = useState(false);
  const [email, setEmail] = useState<Answer['email'] | null>(null);
  const [mailTo, setMailTo] = useState<string | null>(null);
  const serial = useRef(0);
  const scroller = useRef<ScrollViewInstance>(null);

  const thinking = asked !== null;
  const last = entries[entries.length - 1];
  const latest = last?.details;
  const people = entries.reduceRight<Person[]>((found, e) => (found.length ? found : (e.details?.contacts ?? NO_PEOPLE)), NO_PEOPLE);
  const micOn = voice.phase !== 'off';
  // Without the voice there is only typing.
  const canTalk = !!guide?.voiceReady;
  const types = typing || !canTalk;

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
    const aloud = voice.answer(question);
    const history = entries.filter((e) => e.details).slice(-10).map((e) => ({ question: e.question.slice(0, 600), answer: e.answer.slice(0, 900) }));
    try {
      const answer = await action<Answer>('work_conversation', { taskId: id, version: task.version, question: question.slice(0, 600), mode, history }, undefined, undefined, undefined, aloud ? (words) => mine === serial.current && aloud.add(words) : undefined);
      if (mine !== serial.current) return;
      aloud?.end(answer.answer);
      setAsked(null);
      if (answer.recipient) setMailTo(answer.recipient);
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
    setDetails(false);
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
  /** What was cut off by Pause is said again on Continue; a pause while listening just listens again. */
  const cut = useRef(false);
  const pause = () => {
    cut.current = voice.phase === 'speaking' || thinking;
    serial.current++;
    setAsked(null);
    voice.stop();
  };
  const resume = () => {
    if (!agreed.yes) return setConsent(true);
    voice.start(cut.current || voice.reason !== 'off' ? (last?.spoken ?? '') : '');
    cut.current = false;
    // Paused before its first words came.
    if (!last && talks) void ask('brief', '');
  };
  // The task's own page has no room to show that the microphone is on, so it is off there and comes back after.
  const talked = useRef(false);
  const openDetails = () => {
    talked.current = micOn;
    if (micOn) pause();
    setDetails(true);
  };
  const closeDetails = () => {
    setDetails(false);
    if (talked.current) resume();
    talked.current = false;
  };
  const type = () => {
    if (micOn) pause();
    setConsent(false);
    setTyping(true);
  };
  const repeat = () => {
    if (last) voice.say(last.spoken);
  };

  const answer = (words: string) => {
    if (saving) return;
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
  const speakable = !saving && !typed.trim();
  // What was said is answered by the task on screen, as it stands now.
  useEffect(() => {
    voice.turn.current = { key: speakable ? `${id}:${task.version}` : '', taskId: id, receive: answer, pause: () => undefined };
  });
  // Talking is how the page opens. The first time, it asks before the microphone is used.
  useEffect(() => {
    if (greeted.current || agreed.yes === undefined || !guide?.voiceReady || typing) return;
    greeted.current = true;
    if (agreed.yes) voice.start(last?.spoken ?? '');
    else setConsent(true);
  });
  useEffect(() => {
    scroller.current?.scrollToEnd({ animated: true });
  }, [entries.length, asked, voice.caption, draft?.kind]);
  // The keyboard takes half the page: what was being read stays in sight, a waiting change from its top.
  const review = useRef(0);
  const reviewing = !!draft;
  useEffect(() => {
    if (!keyboard) return;
    // Once the page has made room for it.
    const timer = setTimeout(() => {
      if (reviewing) scroller.current?.scrollTo({ y: review.current, animated: true });
      else scroller.current?.scrollToEnd({ animated: true });
    }, 150);
    return () => clearTimeout(timer);
  }, [keyboard, reviewing]);

  const state: TalkState = voice.phase === 'off' ? (canTalk && agreed.yes === undefined ? 'connecting' : 'paused') : thinking && voice.phase !== 'hearing' && voice.phase !== 'speaking' && voice.phase !== 'connecting' ? 'thinking' : voice.phase;
  const step = latest?.step;
  const proposed = step === 'outcome' ? outcomes.find((o) => o.key === latest?.outcome) : undefined;
  type Act = { key: string; label: string; Icon: LucideIcon; run: () => void; best?: boolean };
  const acts: Act[] = [
    ...(shared ? (allowed(task, 'claim') ? [{ key: 'claim', label: t('guide.claim'), Icon: Hand, run: claim, best: true }] : []) : []),
    ...(proposed ? [{ key: 'proposed', label: proposed.label, Icon: Tag, run: () => propose('call', '', { result: proposed, at: proposed.nextDue }), best: true }] : []),
    ...(!shared && callable.length ? [{ key: 'call', label: t('guide.callNow'), Icon: Phone, run: () => setCalling(true), best: step === 'call' || (isCall && !dialled && !placed) }] : []),
    ...(talks ? [{ key: 'email', label: t('guide.draftEmail'), Icon: Mail, run: () => (email ? setEmail({ ...email }) : void ask('email', t('guide.draftEmail'))), best: step === 'email' }] : []),
    ...(!shared && !started ? [{ key: 'begin', label: t('m.live.begin'), Icon: ArrowRight, run: () => begin() }] : []),
    ...(allowed(task, 'complete') ? [{ key: 'complete', label: t('guide.finishTask'), Icon: CheckCircle2, run: () => propose('complete', ''), best: step === 'complete' }, { key: 'follow', label: t('guide.follow'), Icon: CalendarPlus, run: () => propose('complete', '', { followUp: true }), best: step === 'schedule' }] : []),
    ...(allowed(task, 'snooze') ? [{ key: 'snooze', label: t('guide.snooze'), Icon: BellOff, run: () => propose('snooze', '') }] : []),
    ...(started || dialled ? outcomes.filter((o) => o !== proposed).map((o) => ({ key: o.key, label: o.label, Icon: Tag, run: () => propose('call', '', { result: o, at: o.nextDue }) })) : []),
  ];
  // One thing to press; the rest waits under More.
  const main = acts.find((a) => a.best) ?? acts.find((a) => a.key === 'begin') ?? acts[0];
  const act = (a: Act) => {
    hush();
    a.run();
  };

  const top = (
    <Pressable onPress={details ? closeDetails : openDetails} accessibilityRole="button" accessibilityHint={t(details ? 'm.live.backToAgent' : 'm.live.details')} style={({ pressed }) => ({ ...rtl.row, alignItems: 'center', gap: 8, paddingHorizontal: spacing.lg, paddingVertical: 8, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flex: 1, gap: 4 }}>
        <T variant="bodyStrong" numberOfLines={2}>
          {task.title}
        </T>
        <T variant="small" color={task.overdue ? c.danger : c.textMuted} numberOfLines={1}>
          {[task.parent?.title, reason, task.priority?.label].filter(Boolean).join(' · ')}
        </T>
      </View>
      <ChevronDown size={20} color={c.textMuted} style={details ? { transform: [{ rotate: '180deg' }] } : undefined} />
    </Pressable>
  );
  if (details) {
    return (
      <View style={{ flex: 1, paddingBottom: insets.bottom + 10 }}>
        {top}
        <WorkStep entity="task" id={id} guided onSkip={onSkip} onHold={onHold} />
        <View style={{ paddingHorizontal: spacing.lg, paddingTop: 10 }}>
          <Button title={t('m.live.backToAgent')} variant="raised" fullWidth onPress={closeDetails} />
        </View>
      </View>
    );
  }
  const openMore = () => {
    setInMore(keyboard);
    Keyboard.dismiss();
    setMore(true);
  };
  const send = () => {
    const words = typed.trim();
    setTyped('');
    if (words) answer(words);
  };
  return (
    // Anything too tall for a small screen gives way at the top, never at the typing bar.
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      {keyboard && short ? null : top}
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
        {draft ? (
          <View onLayout={(e) => (review.current = e.nativeEvent.layout.y)}>
            <Review task={task} draft={draft} saving={saving} called={!!dialled || !!placed} onChange={setDraft} onDiscard={() => { hush(); discard(); }} onSave={save} />
          </View>
        ) : null}
      </ScrollView>

      <View style={{ borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.card, paddingTop: 10 }}>
        <View style={{ gap: 10 }}>
          {!draft && !saving && !consent && !keyboard ? (
            <View style={{ ...rtl.row, gap: 8, paddingHorizontal: spacing.lg }}>
              {main ? <Button title={main.label} size="md" variant="raised" disabled={thinking} icon={<main.Icon size={18} color={c.primary} style={main.key === 'begin' ? mirror : undefined} />} onPress={() => act(main)} style={{ flex: 1 }} /> : null}
              {/* The next steps as round buttons, as on the web; a long press names one, and the rest wait under More. */}
              {acts.filter((a) => a !== main).slice(0, 3).map((a) => (
                <IconButton key={a.key} label={a.label} size={42} variant="soft" disabled={thinking} icon={<a.Icon size={19} color={c.depth.pillText} />} onPress={() => act(a)} />
              ))}
              <IconButton label={t('m.live.more')} size={42} variant="soft" icon={<ChevronUp size={20} color={c.text} />} onPress={openMore} />
            </View>
          ) : null}
          {consent && !micOn ? (
            <View style={{ marginHorizontal: spacing.lg, padding: 14, gap: 10, borderRadius: radius.card, backgroundColor: c.primarySoft }}>
              <T variant="small">{t('guide.disclosure')}</T>
              <Button
                title={t('m.live.start')}
                variant="raised"
                fullWidth
                onPress={() => {
                  setConsent(false);
                  agreed.agree();
                  voice.start(last?.spoken ?? '');
                }}
              />
              <Button title={t('m.live.typeInstead')} variant="ghost" size="sm" onPress={type} />
            </View>
          ) : types ? (
            <>
              {keyboard ? null : (
                <T variant="small" muted style={{ textAlign: 'center', paddingHorizontal: spacing.lg }}>
                  {t(canTalk ? 'm.live.typing' : 'guide.disabled')}
                </T>
              )}
              <View style={{ ...rtl.row, alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg }}>
                {canTalk ? (
                  <BackToTalking
                    disabled={saving}
                    onPress={() => {
                      setTyping(false);
                      setTyped('');
                      resume();
                    }}
                  />
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                {/* With the keyboard open, every action waits under this one. */}
                {keyboard && !draft ? <IconButton label={t('m.live.more')} icon={<ChevronUp size={20} color={c.text} />} variant="soft" disabled={saving} onPress={openMore} /> : null}
                <IconButton label={t('m.live.next')} icon={<SkipForward size={20} color={c.text} style={mirror} />} disabled={saving} onPress={onSkip} />
              </View>
              {/* Always last: the typing bar sits right on the keyboard, with every button above it. */}
              <TypingBar value={typed} onChange={setTyped} onSend={send} disabled={saving} open={typing} />
            </>
          ) : (
            <TalkPanel state={state} why={voice.reason} busy={saving} onStop={() => { hush(); voice.mute(false); }} onMute={voice.mute} onPause={pause} onContinue={resume} onType={type} onNext={onSkip} />
          )}
        </View>
        <KeyboardRoom closed={Math.max(insets.bottom - 8, 10)} />
      </View>

      <Sheet visible={more} onClose={() => setMore(false)} title={t('m.live.more')}>
        {[
          ...acts.filter((a) => a !== main || inMore).map((a) => ({ ...a, run: () => act(a), off: thinking })),
          ...(last && micOn ? [{ key: 'repeat', label: t('guide.repeat'), Icon: RotateCcw, run: repeat, off: thinking }] : []),
          { key: 'details', label: t('m.live.details'), Icon: ScrollText, run: openDetails, off: false },
        ].filter((a) => !a.off).map(({ key, label, Icon, run }) => (
          <SheetOption
            key={key}
            label={label}
            icon={<Icon size={20} color={c.textMuted} />}
            onPress={() => {
              setMore(false);
              afterSheet(run);
            }}
          />
        ))}
      </Sheet>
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
      {email ? <EmailDraft key={mailTo ?? ''} to={mailTo} onTo={setMailTo} email={email} people={people.filter((p) => p.canEmail)} onChange={setEmail} onLeave={voice.stop} /> : null}
    </View>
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
      <View style={mine ? { ...c.depth.row, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10 } : undefined}>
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
function EmailDraft({ email, people, to: named, onTo, onChange, onLeave }: { to: string | null; onTo: (id: string) => void; email: NonNullable<Answer['email']>; people: Person[]; onChange: (e: Answer['email'] | null) => void; onLeave: () => void }) {
  const { t } = useTranslation();
  const { rtl } = useTheme();
  const [copied, setCopied] = useState(false);
  const to = named && people.some((p) => p.id === named) ? named : people.length === 1 ? people[0]!.id : null;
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
            <Pill key={p.id} label={[p.name, p.role].filter(Boolean).join(' · ')} selected={p.id === to} onPress={() => onTo(p.id)} />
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
