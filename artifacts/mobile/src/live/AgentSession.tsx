import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useEffect, useRef, useState } from 'react';
import { useMe } from '@/src/store/auth';
import { AgentStep, type Exchange } from './AgentStep';
import { useVoice } from './voice';

/** Whether this person has read, on this phone, where their voice is sent and agreed to it. `yes` is undefined until that is known. */
function useVoiceConsent() {
  const { user } = useMe();
  const key = `br.live-voice:${user.id}`;
  const [yes, setYes] = useState<boolean>();
  useEffect(() => {
    let current = true;
    AsyncStorage.getItem(key)
      .catch(() => null)
      .then((saved) => current && setYes(saved === 'yes'));
    return () => {
      current = false;
    };
  }, [key]);
  const agree = () => {
    setYes(true);
    // Not kept, it is only asked again.
    AsyncStorage.setItem(key, 'yes').catch(() => undefined);
  };
  return { yes, agree };
}
export type VoiceConsent = ReturnType<typeof useVoiceConsent>;

/** The Live Agent over a run: the voice and what was said stay from task to task, and are gone when it closes. */
export function AgentSession({ id, ...rest }: { id: string; fromSelection: boolean; onSkip: () => void; onHold: (held: boolean) => void }) {
  const voice = useVoice();
  const agreed = useVoiceConsent();
  // The voice turns itself on once; turned off by hand, it stays off from task to task.
  const greeted = useRef(false);
  // Typing instead of talking, also kept from task to task.
  const typing = useState(false);
  const memory = useRef(new Map<string, Exchange[]>());
  return <AgentStep key={id} id={id} voice={voice} agreed={agreed} greeted={greeted} typing={typing} memory={memory} {...rest} />;
}
