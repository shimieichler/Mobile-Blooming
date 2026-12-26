import React, { useRef } from 'react';
import { AgentStep, type Exchange } from './AgentStep';
import { useVoice } from './voice';

/** The Live Agent over a run: the voice and what was said stay from task to task, and are gone when it closes. */
export function AgentSession({ id, ...rest }: { id: string; fromSelection: boolean; onSkip: () => void; onHold: (held: boolean) => void }) {
  const voice = useVoice();
  const memory = useRef(new Map<string, Exchange[]>());
  return <AgentStep key={id} id={id} voice={voice} memory={memory} {...rest} />;
}
