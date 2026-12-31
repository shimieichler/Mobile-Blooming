/** The Assistant's conversation: one for the whole app, so the tab and the full page show the same one. Kept in memory only. */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { action, HttpError, type Hear } from '@/src/api/live';
import type { RowCtx } from '@/src/platform/api';
import { useAuth } from '@/src/store/auth';

export type AskFile = { name: string; text: string; cut: boolean };
/** A change the platform checked and put in words; nothing is saved before Approve. */
export type Proposal = { action: string; inputs: Record<string, unknown>; reason: string; kind: string; id: string; creates: boolean; word: string; title: string; about: string[]; edits: { path: string[]; label: string; type: string; value: unknown; from: unknown; options: { key: string; label: string }[] | null }[] };
export type ChangeState = 'open' | 'saved' | 'dropped';
export type Go = { path?: string; row?: RowCtx; tab?: string };
export type Exchange = { proposals?: Proposal[]; state?: ChangeState; id: number; question: string; file?: AskFile; answer?: string; links?: (RowCtx & { label: string })[]; error?: string };
type Reply = { answer: string | null; lookups: unknown[]; links: (RowCtx & { label: string })[]; steps?: unknown[]; problem?: string | null; go?: Go | null };
type Answer = { answer: string; links: Reply['links']; proposals: Proposal[]; go: Go | null };

/** For an answer that is spoken: each sentence as it comes, and that something is being looked up. */
export type Aloud = { hear: Hear; looking: () => void };

const ROUNDS = 6;
const HISTORY = 8;
/** The platform waits up to a minute for the model. */
const WAIT_MS = 75_000;

/** The platform names the reads it needs and is asked again with them until it answers. Changes it drafts are checked first; ones that cannot run go back to it with the reason. */
async function askPlatform(ask: { question: string; mode: 'text' | 'voice'; history: { question: string; answer: string }[]; file?: AskFile }, current: () => boolean, aloud?: Aloud): Promise<Answer | null> {
  let lookups: unknown[] = [];
  let refused: string | undefined;
  for (let round = 0; round < ROUNDS; round++) {
    const reply = await action<Reply>('assistant_ask', { ...ask, lookups, round, ...(refused ? { refused } : {}) }, undefined, WAIT_MS, undefined, aloud && ((words) => current() && aloud.hear(words)));
    if (!current()) return null;
    if (reply.problem) {
      refused = reply.problem;
      continue;
    }
    if (reply.steps?.length) {
      const checked = await action<{ proposals: Proposal[]; problem: string | null }>('assistant_prepare', { steps: reply.steps }, undefined, WAIT_MS);
      if (!current()) return null;
      if (!checked.problem) return { answer: reply.answer ?? '', links: [], proposals: checked.proposals, go: null };
      refused = checked.problem;
      continue;
    }
    if (reply.answer !== null) return { answer: reply.answer, links: reply.links, proposals: [], go: reply.go ?? null };
    lookups = [...lookups, ...reply.lookups];
    aloud?.looking();
  }
  throw new HttpError(503, 'no_answer', 'No answer');
}
/** The changes in one line, for the next question ("make it five o'clock instead"). */
const inWords = (all: Proposal[]) => all.map((p) => `${p.creates ? 'new ' : ''}${p.word} ${p.title}: ${p.edits.map((e) => `${e.label} ${e.options?.find((o) => o.key === e.value)?.label ?? (typeof e.value === 'object' ? JSON.stringify(e.value) : String(e.value))}`).join(', ')}`).join('; ');
const past = (e: Exchange) => (e.answer! + (e.proposals?.length ? ` [prepared, ${e.state === 'saved' ? 'approved and saved' : e.state === 'dropped' ? 'cancelled' : 'not approved yet'}: ${inWords(e.proposals)}]` : '')).slice(0, 2000);

type Conversation = {
  entries: Exchange[];
  /** Asks, and gives the words to speak: the answer, or why there is none. Null when a newer question replaced it. */
  ask: (question: string, mode: 'text' | 'voice', file?: AskFile, aloud?: Aloud) => Promise<{ words: string; go: Go | null } | null>;
  mark: (id: number, state: ChangeState) => void;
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
    async (words, mode, file, aloud) => {
      const question = words.trim().slice(0, 1000);
      if (!question) return null;
      const id = ++serial.current;
      const answered = entries.filter((e) => e.answer !== undefined);
      const history = answered.slice(-HISTORY).map((e) => ({ question: e.question, answer: past(e) }));
      // Follow-up questions keep the last attached file.
      const about = file ?? [...entries].reverse().find((e) => e.file)?.file;
      // A new question replaces one still being looked up, or a failed one.
      setEntries([...answered, { id, question, ...(file ? { file } : {}) }]);
      const settle = (part: Partial<Exchange>) => setEntries((all) => all.map((e) => (e.id === id ? { ...e, ...part } : e)));
      try {
        const reply = await askPlatform({ question, mode, history, ...(about ? { file: about } : {}) }, () => serial.current === id, aloud);
        if (!reply) return null;
        settle({ answer: reply.answer, links: reply.links, ...(reply.proposals.length ? { proposals: reply.proposals, state: 'open' as const } : {}) });
        return { words: reply.answer, go: reply.go };
      } catch (e) {
        if (serial.current !== id) return null;
        const status = e instanceof HttpError ? e.status : 0;
        const error = t(status === 429 ? 'm.ask.slow' : status === 403 ? 'm.ask.disabled' : 'm.ask.failed');
        settle({ error });
        return { words: error, go: null };
      }
    },
    [entries, t],
  );
  const mark = useCallback((id: number, state: ChangeState) => setEntries((all) => all.map((e) => (e.id === id ? { ...e, state } : e))), []);
  const value = useMemo(() => ({ entries, ask, mark, clear }), [entries, ask, mark, clear]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAssistant(): Conversation {
  const v = useContext(Context);
  if (!v) throw new Error('useAssistant outside AssistantProvider');
  return v;
}
