/** Who has the floor in a spoken conversation: the same rules as the web's Live Agent (turns.ts there). */

/** Quiet that ends a turn. Short, because a sentence that sounds unfinished is waited for and one that goes on is joined. */
export const SILENCE_SECS = '0.6';
export const UNFINISHED_MS = 1400;

const UNFINISHED = /(?:[-–—…,]|\b(?:can you|could you|because|and|or|but|so|then|if|when|the|a|an|to|of|for|with|from|about|my|i need to|i want to|um+|uh+))\.{0,3}$/i;
export const unfinished = (words: string) => UNFINISHED.test(words.trim());

/** Sounds of someone listening, not of someone who wants to speak. */
const LISTENING = new Set(['uh', 'huh', 'um', 'hm', 'hmm', 'mm', 'mhm', 'mmhmm', 'ah', 'oh', 'yeah', 'yep', 'yes', 'ok', 'okay', 'right', 'sure', 'wow', 'יאָ', 'יא', 'אהא']);
const STOPS = new Set(['stop', 'wait', 'no', 'pause', 'hold', 'enough', 'quiet', 'וואַרט', 'ווארט', 'שטאָפּ', 'שטאפ', 'ניין', 'גענוג']);
const wordsOf = (s: string) => s.toLowerCase().replace(/['’]/g, '').match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

export const onlyListening = (words: string) => wordsOf(words).every((w) => LISTENING.has(w));
const STOP_ONLY = new Set(['stop', 'wait', 'hold', 'on', 'enough', 'quiet', 'a', 'one', 'minute', 'second', 'moment', 'please', 'וואַרט', 'ווארט', 'שטאָפּ', 'שטאפ', 'גענוג']);
export const onlyStop = (words: string) => wordsOf(words).every((w) => STOP_ONLY.has(w));
/** The agent's own voice, picked up by the microphone. */
export const isEcho = (words: string, spoken: string) => ` ${wordsOf(spoken).join(' ')} `.includes(` ${wordsOf(words).join(' ')} `);
/** Whether what was heard while the agent speaks should stop it: a word to stop, or a person who goes on talking. */
export function takesFloor(words: string, spoken: string): boolean {
  const heard = wordsOf(words);
  if (!heard.length || onlyListening(words) || isEcho(words, spoken)) return false;
  return heard.length > 1 || STOPS.has(heard[0]!);
}

/** The words of an answer still to be spoken once some of it was: all of it when it turned out different. */
export function restOf(full: string, said: string): string {
  const flat = (s: string) => s.replace(/\s+/g, ' ').trim();
  const [all, done] = [flat(full), flat(said)];
  return all.startsWith(done) ? all.slice(done.length).trim() : all;
}
