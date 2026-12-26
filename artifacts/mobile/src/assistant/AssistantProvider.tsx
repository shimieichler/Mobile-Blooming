/** The Assistant's conversation: one for the whole app, so the tab and the full page show the same one. Kept in memory only. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { action, HttpError } from '@/src/api/live';
import type { RowCtx } from '@/src/platform/api';
import { useAuth } from '@/src/store/auth';

export type AskFile = { name: string; text: string; cut: boolean };
export type Exchange = { id: number; question: string; file?: AskFile; answer?: string; links?: (RowCtx & { label: string })[]; error?: string };
type Reply = { answer: string | null; lookups: unknown[]; links: (RowCtx & { label: string })[] };

const ROUNDS = 4;
const HISTORY = 8;
/** The platform waits up to a minute for the model. */
const WAIT_MS = 75_000;

/** The platform names the reads it needs and is asked again with them until it answers. */
async function askPlatform(ask: { question: string; mode: 'text' | 'voice'; history: { question: string; answer: string }[]; file?: AskFile }, current: () => boolean): Promise<Reply | null> {
  let lookups: unknown[] = [];
  for (let round = 0; round < ROUNDS; round++) {
    const reply = await action<Reply>('assistant_ask', { ...ask, lookups, round }, undefined, WAIT_MS);
    if (!current()) return null;
    if (reply.answer !== null) return reply;
    lookups = [...lookups, ...reply.lookups];
  }
  throw new HttpError(503, 'no_answer', 'No answer');
}

type Conversation = {
  entries: Exchange[];
  /** Asks, and gives the words to speak: the answer, or why there is none. Null when a newer question replaced it. */
  ask: (question: string, mode: 'text' | 'voice', file?: AskFile) => Promise<string | null>;
  clear: () => void;
};
const Context = createContext<Conversation | null>(null);

export function AssistantProvider({ children }: { children: React.ReactNode }) {
  const { t } = useTranslation();
  const owner = useAuth().user?.id ?? null;
  const [entries, setEntries] = useState<Exchange[]>([]);
  const serial = useRef(0);

  const clear = useCallback(() => {
    serial.current++;
    setEntries([]);
  }, []);
  // One person's conversation never shows for the next person on this phone.
  useEffect(() => clear, [owner, clear]);

  const ask = useCallback<Conversation['ask']>(
    async (words, mode, file) => {
      const question = words.trim().slice(0, 1000);
      if (!question) return null;
      const id = ++serial.current;
      const answered = entries.filter((e) => e.answer !== undefined);
      const history = answered.slice(-HISTORY).map((e) => ({ question: e.question, answer: e.answer!.slice(0, 2000) }));
      // Follow-up questions keep the last attached file.
      const about = file ?? [...entries].reverse().find((e) => e.file)?.file;
      // A new question replaces one still being looked up, or a failed one.
      setEntries([...answered, { id, question, ...(file ? { file } : {}) }]);
      const settle = (part: Partial<Exchange>) => setEntries((all) => all.map((e) => (e.id === id ? { ...e, ...part } : e)));
      try {
        const reply = await askPlatform({ question, mode, history, ...(about ? { file: about } : {}) }, () => serial.current === id);
        if (!reply) return null;
        settle({ answer: reply.answer!, links: reply.links });
        return reply.answer;
      } catch (e) {
        if (serial.current !== id) return null;
        const status = e instanceof HttpError ? e.status : 0;
        const error = t(status === 429 ? 'm.ask.slow' : status === 403 ? 'm.ask.disabled' : 'm.ask.failed');
        settle({ error });
        return error;
      }
    },
    [entries, t],
  );
  const value = useMemo(() => ({ entries, ask, clear }), [entries, ask, clear]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAssistant(): Conversation {
  const v = useContext(Context);
  if (!v) throw new Error('useAssistant outside AssistantProvider');
  return v;
}
