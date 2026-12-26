/**
 * Call flow (guide §9.1): call sheet → tel: dialer → post-call log sheet on
 * return to foreground (within 2 hours).
 */
import * as Haptics from 'expo-haptics';
import { Phone } from 'lucide-react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform, Switch, View } from 'react-native';
import { useLogCall } from '@/src/features/hooks';
import { dateTime, relative } from '@/src/i18n/format';
import { useChoices, useWord } from '@/src/platform/hooks';
import { useTheme } from '@/src/theme/ThemeProvider';
import type { CallResult, Contact, Task } from '@/src/types';
import { followUpFor, REACHED, type FollowUp } from '@/src/utils/callResults';
import { errorKey } from '@/src/utils/errorKey';
import { formatPhone, openUrl, telUrl } from '@/src/utils/phone';
import { Button, Input, Pill, Sheet, SheetOption, T, useToast } from '@/src/components/ui';

type Pending = { contact: Contact; startedAt: number; returnsCommunicationId: string | null; phoneId?: string; task?: Task };

/** `task`: the task the call is made from; its result is logged on it. */
type CallOptions = { returnsCommunicationId?: string | null; task?: Task };
type CallsContextValue = {
  startCall: (contact: Contact, opts?: CallOptions) => void;
};

const CallsContext = createContext<CallsContextValue | null>(null);
const TWO_HOURS = 2 * 3600 * 1000;

export function CallsProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const toast = useToast();
  const logCall = useLogCall();
  const word = useWord();

  const [pickFor, setPickFor] = useState<Pending | null>(null);
  const [logFor, setLogFor] = useState<Pending | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const appState = useRef(AppState.currentState);

  // Post-call sheet when the app returns to the foreground.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      const was = appState.current;
      appState.current = next;
      if (next === 'active' && was !== 'active' && pendingRef.current) {
        const p = pendingRef.current;
        pendingRef.current = null;
        if (Date.now() - p.startedAt <= TWO_HOURS) setLogFor(p);
      }
    });
    return () => sub.remove();
  }, []);

  const startCall = useCallback(
    (contact: Contact, opts?: CallOptions) => {
      if (contact.preferences.doNotContact) {
        toast.show(t('m.contact.dncHint'), 'error');
        return;
      }
      if (!contact.phones.length) {
        toast.show(t('m.call.noPhone'), 'error');
        return;
      }
      setPickFor({ contact, startedAt: Date.now(), returnsCommunicationId: opts?.returnsCommunicationId ?? null, task: opts?.task });
    },
    [t, toast],
  );

  const dial = async (p: Pending, { number, id }: Contact['phones'][number]) => {
    setPickFor(null);
    const started: Pending = { ...p, startedAt: Date.now(), phoneId: id };
    pendingRef.current = started;
    const ok = await openUrl(telUrl(number));
    if (!ok) {
      pendingRef.current = null;
      toast.show(t('m.call.dialerFailed'), 'error');
      return;
    }
    if (Platform.OS === 'web') {
      // No AppState transition on web: open the log sheet shortly after dialing.
      setTimeout(() => {
        if (pendingRef.current === started) {
          pendingRef.current = null;
          setLogFor(started);
        }
      }, 1500);
    }
  };

  const value = useMemo(() => ({ startCall }), [startCall]);

  return (
    <CallsContext.Provider value={value}>
      {children}

      <Sheet
        visible={!!pickFor}
        onClose={() => setPickFor(null)}
        title={pickFor ? t('m.call.title', { name: `${pickFor.contact.firstName} ${pickFor.contact.lastName}` }) : undefined}
      >
        {pickFor?.contact.phones.map((ph) => (
          <SheetOption
            key={ph.number}
            label={formatPhone(ph.number)}
            sub={ph.label}
            icon={<Phone size={20} color={c.isDark ? c.primary : c.primaryPressed} />}
            onPress={() => void dial(pickFor, ph)}
          />
        ))}
        <T variant="caption" muted style={{ marginTop: 10, marginBottom: 6 }}>
          {t('m.call.recordingNotice')}
        </T>
      </Sheet>

      {logFor ? (
        <CallLogSheet
          pending={logFor}
          saving={logCall.isPending}
          onSkip={() => setLogFor(null)}
          onSave={async (data) => {
            try {
              const res = await logCall.mutateAsync({
                contactId: logFor.contact.id,
                outcome: data.outcome,
                durationSec: data.outcome === REACHED ? data.minutes * 60 : 0,
                note: data.note,
                startedAt: new Date(logFor.startedAt).toISOString(),
                followUp: data.followUp && { ...data.followUp, title: `${word('taskTypes', data.followUp.type)} · ${logFor.contact.firstName} ${logFor.contact.lastName}` },
                returnsCommunicationId: logFor.returnsCommunicationId,
                phoneId: logFor.phoneId,
                taskId: taskOfCall(logFor)?.id,
              });
              setLogFor(null);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              if (res.followUpFailed) toast.show(t('m.call.followUpFailed'), 'error');
              else toast.show(res.followUpTask ? t('m.call.followUpCreated') : t('m.call.logged'), 'success');
            } catch (e) {
              toast.show(t(errorKey(e)), 'error');
            }
          }}
          startedLabel={t('m.call.logBody', {
            name: `${logFor.contact.firstName} ${logFor.contact.lastName}`,
            when: relative(logFor.startedAt, lang),
          })}
        />
      ) : null}
    </CallsContext.Provider>
  );
}

/** The task a call's result is logged on: one the platform keeps, open and mine. It then moves the task's date itself. */
function taskOfCall({ task }: Pending): Task | null {
  return task?.version !== undefined && task.assigneeId && task.status === 'open' ? task : null;
}

function CallLogSheet({
  pending,
  onSave,
  onSkip,
  saving,
  startedLabel,
}: {
  pending: Pending;
  onSave: (d: { outcome: CallResult; minutes: number; note: string; followUp: FollowUp | null }) => void;
  onSkip: () => void;
  saving: boolean;
  startedLabel: string;
}) {
  const { t } = useTranslation();
  const word = useWord();
  const results = useChoices('callResults');
  const { c, lang, rtl } = useTheme();
  const estimated = Math.max(1, Math.round((Date.now() - pending.startedAt) / 60000));
  const [outcome, setOutcome] = useState<CallResult | null>(null);
  const [minutes, setMinutes] = useState(String(estimated));
  const [note, setNote] = useState('');
  const [wantFollowUp, setWantFollowUp] = useState(true);
  const onTask = taskOfCall(pending);
  const followUp = useMemo(() => (outcome && !onTask ? followUpFor(outcome, pending.contact.roles) : null), [outcome, onTask, pending.contact.roles]);

  return (
    <Sheet
      visible
      onClose={onSkip}
      title={t('m.call.logTitle')}
      footer={
        <View style={{ ...rtl.row, gap: 10 }}>
          <Button title={t('m.call.skip')} variant="outline" onPress={onSkip} style={{ flex: 1 }} />
          <Button
            title={t('m.call.save')}
            loading={saving}
            disabled={!outcome}
            onPress={() => outcome && onSave({ outcome, minutes: Math.max(0, parseInt(minutes, 10) || 0), note, followUp: wantFollowUp ? followUp : null })}
            style={{ flex: 2 }}
          />
        </View>
      }
    >
      <T variant="small" muted style={{ marginBottom: 14 }}>
        {startedLabel}
      </T>
      <T variant="label" muted style={{ marginBottom: 8 }}>
        {t('m.call.outcome')}
      </T>
      <View style={{ ...rtl.row, flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {results.map(({ key: o, label }) => (
          <Pill key={o} label={label} selected={outcome === o} tone={o === 'do_not_call' ? 'danger' : 'neutral'} onPress={() => setOutcome(o)} />
        ))}
      </View>

      {outcome === REACHED ? (
        <>
          <T variant="label" muted style={{ marginBottom: 8 }}>
            {t('m.call.duration')}
          </T>
          <Input value={minutes} onChangeText={setMinutes} keyboardType="number-pad" containerStyle={{ marginBottom: 16, width: 120 }} />
        </>
      ) : null}

      <T variant="label" muted style={{ marginBottom: 8 }}>
        {t('m.call.note')}
      </T>
      <Input value={note} onChangeText={setNote} multiline placeholder={t('m.call.notePlaceholder')} containerStyle={{ marginBottom: 16 }} />

      {onTask ? (
        <T variant="small" muted style={{ marginBottom: 8 }}>
          {t('m.call.onTask', { title: onTask.title })}
        </T>
      ) : null}
      {followUp ? (
        <View style={{ ...rtl.row, alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <T variant="body">{t('m.call.createFollowUp')}</T>
            <T variant="small" muted>
              {word('taskTypes', followUp.type)} · {dateTime(followUp.dueAt, lang)}
            </T>
          </View>
          <Switch value={wantFollowUp} onValueChange={setWantFollowUp} trackColor={{ true: c.primaryFill }} thumbColor="#fff" />
        </View>
      ) : null}
    </Sheet>
  );
}

export function useCalls(): CallsContextValue {
  const v = useContext(CallsContext);
  if (!v) throw new Error('useCalls outside CallsProvider');
  return v;
}
