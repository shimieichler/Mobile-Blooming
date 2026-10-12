/**
 * Call flow (guide §9.1): call sheet → tel: dialer → post-call log sheet on
 * return to foreground (within 2 hours).
 */
import * as Haptics from 'expo-haptics';
import { Phone } from 'lucide-react-native';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Platform, Pressable, Switch, View } from 'react-native';
import { useLogCall } from '@/src/features/hooks';
import { relative } from '@/src/i18n/format';
import { useTheme } from '@/src/theme/ThemeProvider';
import { radius } from '@/src/theme/tokens';
import type { Contact } from '@/src/types';
import { formatPhone, openUrl, telUrl } from '@/src/utils/phone';
import { Button, Input, Sheet, SheetOption, T, useToast } from '@/src/components/ui';

type Pending = { contact: Contact; startedAt: number; returnsCommunicationId: string | null };
type Outcome = 'reached' | 'voicemail' | 'no_answer';

type CallsContextValue = {
  startCall: (contact: Contact, opts?: { returnsCommunicationId?: string | null }) => void;
};

const CallsContext = createContext<CallsContextValue | null>(null);
const TWO_HOURS = 2 * 3600 * 1000;

export function CallsProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const { c, lang } = useTheme();
  const toast = useToast();
  const logCall = useLogCall();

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
    (contact: Contact, opts?: { returnsCommunicationId?: string | null }) => {
      if (contact.preferences.doNotContact) {
        toast.show(t('m.contact.dncHint'), 'error');
        return;
      }
      if (!contact.phones.length) {
        toast.show(t('m.call.noPhone'), 'error');
        return;
      }
      setPickFor({ contact, startedAt: Date.now(), returnsCommunicationId: opts?.returnsCommunicationId ?? null });
    },
    [t, toast],
  );

  const dial = async (p: Pending, number: string) => {
    setPickFor(null);
    const started: Pending = { ...p, startedAt: Date.now() };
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
            onPress={() => void dial(pickFor, ph.number)}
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
                durationSec: data.minutes * 60,
                note: data.note,
                startedAt: new Date(logFor.startedAt).toISOString(),
                createFollowUp: data.createFollowUp,
                returnsCommunicationId: logFor.returnsCommunicationId,
              });
              setLogFor(null);
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              toast.show(res.followUpTask ? t('m.call.followUpCreated') : t('m.call.logged'), 'success');
            } catch {
              toast.show(t('common.error'), 'error');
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

function CallLogSheet({
  pending,
  onSave,
  onSkip,
  saving,
  startedLabel,
}: {
  pending: Pending;
  onSave: (d: { outcome: Outcome; minutes: number; note: string; createFollowUp: boolean }) => void;
  onSkip: () => void;
  saving: boolean;
  startedLabel: string;
}) {
  const { t } = useTranslation();
  const { c, font } = useTheme();
  const estimated = Math.max(1, Math.round((Date.now() - pending.startedAt) / 60000));
  const [outcome, setOutcome] = useState<Outcome>('reached');
  const [minutes, setMinutes] = useState(String(estimated));
  const [note, setNote] = useState('');
  const [createFollowUp, setCreateFollowUp] = useState(false);

  const pickOutcome = (o: Outcome) => {
    setOutcome(o);
    if (o === 'no_answer') setCreateFollowUp(true);
  };

  const outcomes: Outcome[] = ['reached', 'voicemail', 'no_answer'];

  return (
    <Sheet
      visible
      onClose={onSkip}
      title={t('m.call.logTitle')}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title={t('m.call.skip')} variant="outline" onPress={onSkip} style={{ flex: 1 }} />
          <Button
            title={t('m.call.save')}
            loading={saving}
            onPress={() => onSave({ outcome, minutes: Math.max(0, parseInt(minutes, 10) || 0), note, createFollowUp })}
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
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        {outcomes.map((o) => {
          const active = o === outcome;
          return (
            <Pressable
              key={o}
              onPress={() => pickOutcome(o)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={{
                flex: 1,
                height: 40,
                borderRadius: radius.pill,
                backgroundColor: active ? c.primary : c.card,
                borderWidth: 1,
                borderColor: active ? 'transparent' : c.border,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <T variant="small" color={active ? c.onPrimary : c.text} style={font('600')}>
                {t(`m.call.outcome.${o}`)}
              </T>
            </Pressable>
          );
        })}
      </View>

      {outcome === 'reached' ? (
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

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <T variant="body">{t('m.call.createFollowUp')}</T>
        <Switch value={createFollowUp} onValueChange={setCreateFollowUp} trackColor={{ true: c.primary }} thumbColor="#fff" />
      </View>
    </Sheet>
  );
}

export function useCalls(): CallsContextValue {
  const v = useContext(CallsContext);
  if (!v) throw new Error('useCalls outside CallsProvider');
  return v;
}
