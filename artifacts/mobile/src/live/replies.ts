/** What a typed or spoken reply means. The same grammar as the web's Live Agent; nothing here saves anything. */
import { instantToWall, wallToInstant } from './zone';
import type { WorkTask } from '@/src/work/WorkStep';

export type Outcome = { key: string; label: string; meaning: string; ends: boolean; nextRequired: boolean; nextDue: string | null };
export type Guidance = { taskId: string; version: number; today: string; tomorrow: string; voiceReady: boolean; conversationReady?: boolean; line: 'practice' | 'line' | null; outcomes: Outcome[] };
export type Draft = {
  taskId: string;
  version: number;
  kind: 'call' | 'complete' | 'snooze';
  result?: Outcome;
  /** The date it proposes, as an instant. */
  at: string | null;
  note: string;
  followUp?: boolean;
  /** Said to have called outside this screen. */
  ownPhone: boolean;
};

type Reply =
  | { kind: 'begin' | 'pause' | 'resume' | 'why' | 'repeat' | 'skip' | 'discard' | 'confirm' | 'noAttempt' | 'unclear' | 'complete' }
  | { kind: 'date' | 'snooze'; wall: string }
  | { kind: 'call'; result: Outcome; wall: string };

const plain = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, '').toLowerCase()
  .replace(/[’']/g, '').replace(/[\u05be.,;!?״"–—]/g, ' ').replace(/\s+/g, ' ').trim();

// A grammar of human replies, not an action/choice registry. Never infer a result the office does not offer.
const wordHours = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const yiHours = ['נול', 'איינס', 'צוויי', 'דריי', 'פיר', 'פינף', 'זעקס', 'זיבן', 'אכט', 'ניין', 'צען', 'עלף', 'צוועלף'];

/** Minute precision, in the office zone. Reject nonexistent and repeated wall times, not just past dates. */
export function futureInstant(wall: string, zone: string | undefined, now = Date.now()): string | null {
  if (!zone) return null;
  const iso = wallToInstant(wall, zone);
  if (!iso || instantToWall(iso, zone) !== wall || Date.parse(iso) <= now) return null;
  for (const mins of [-60, -30, 30, 60]) {
    if (instantToWall(new Date(Date.parse(iso) + mins * 60_000).toISOString(), zone) === wall) return null;
  }
  return iso;
}

// Keep spoken dates finite and reviewable. An unsupported time means "ask", never the automatic preset.
function dateWords(text: string, g: Guidance, previous: string, task: WorkTask, zone: string): string {
  const preset = task.presets?.find(p => plain(p.label) === text);
  if (preset?.at) return instantToWall(preset.at, zone);
  const match = /^(?:(today|tomorrow|היינט|מארגן|\d{4}-\d\d-\d\d)(?: at| אום)? ?|at |אום )?([a-zא-ת]+|\d{1,2})(?::(\d\d))? *(am|pm|a m|p m)?$/.exec(text);
  if (!match) return '';
  const [, when, h, min = '00', ampm] = match;
  const date = when === 'tomorrow' || when === 'מארגן' ? g.tomorrow
    : when === 'today' || when === 'היינט' ? g.today : when || previous.slice(0, 10);
  if (!date || !h) return '';
  let hour = /^\d+$/.test(h) ? Number(h) : Math.max(wordHours.indexOf(h), yiHours.indexOf(h));
  if (hour < 0 || hour > 23 || Number(min) > 59 || (ampm && (hour === 0 || hour > 12))) return '';
  // With a bare hour, propose office daytime (e.g. ten = 10:00, three = 15:00).
  // Always show the full wall time + zone before accepting it. 03:00 stays 03:00.
  if (ampm) hour = (hour % 12) + (ampm.startsWith('p') ? 12 : 0);
  else if (hour >= 1 && hour <= 6 && !h.startsWith('0')) hour += 12;
  return `${date}T${String(hour).padStart(2, '0')}:${min}`;
}

// Synonyms map to the *spoken labels* or an unambiguous semantic flag. Ambiguous matches have no proposal.
const phrases: [RegExp, RegExp][] = [
  [/^(?:no (?:one |body )?(?:answer(?:ed)?|response|pickup)|nobody (?:answered|picked up)|(?:they |he |she )?(?:didnt|did not) (?:answer|pick up)|קיין ענטפער)/, /^(?:no answer|קיין ענטפער)$/],
  [/^(?:i )?(?:left (?:a )?|got (?:the )?|went to )?(?:voice ?mail|קול מעסעדזש)/, /^(?:voice ?mail|קול מעסעדזש)$/],
  [/^(?:line (?:is |was )?)?(?:busy|פארנומען)/, /^(?:busy|פארנומען)$/],
];
const meanings: [RegExp, string][] = [
  [/^(?:they said |he said |she said )?(?:do not call|dont call|stop calling|stop contact)(?: (?:me |them )?again)?/, 'stop'],
  [/^(?:wrong person|wrong number|not the right person)/, 'wrong_contact'],
  [/^(?:not in service|disconnected number|number disconnected)/, 'dead'],
  [/^(?:reached them|they answered|spoke (?:with|to) them|connected|answered)/, 'reached'],
];

/** Read a known label using local copy. A custom CRM string must never become an instruction to the speaker. */
export function readback(result?: Outcome) {
  if (result?.meaning === 'unreached') {
    const label = plain(result.label);
    if (/^(no answer|קיין ענטפער)$/.test(label)) return 'noAnswer';
    if (/^(voice ?mail|קול מעסעדזש)$/.test(label)) return 'voicemail';
    if (/^(busy|פארנומען)$/.test(label)) return 'busy';
  }
  return result && ['reached', 'unreached', 'stop', 'dead', 'wrong_contact'].includes(result.meaning) ? result.meaning : 'other';
}

function callReply(text: string, g: Guidance): { result: Outcome; rest: string } | null {
  const matches = new Map<string, { result: Outcome; rest: string }>();
  function offer(r: Outcome, phrase: string) {
    if (phrase && (text === phrase || text.startsWith(`${phrase} `))) matches.set(r.key, { result: r, rest: text.slice(phrase.length).trim() });
  }
  for (const r of g.outcomes) {
    for (const [pattern, label] of phrases) if (label.test(plain(r.label))) offer(r, pattern.exec(text)?.[0] ?? '');
    for (const [pattern, meaning] of meanings) if (r.meaning === meaning) offer(r, pattern.exec(text)?.[0] ?? '');
    offer(r, plain(r.label));
  }
  return matches.size === 1 ? [...matches.values()][0]! : null;
}

export function understand(text: string, task: WorkTask, g: Guidance, zone: string, draft: Draft | null): Reply {
  const words = plain(text).replace(/^(?:actually|instead|please|make it|change (?:that|it) to|no actually|אייגנטלעך) /, '').replace(/ please$/, '');
  if (/^(?:ok(?:ay)?|yes|ready|lets (?:start|do it)|start|go ahead|יא|אקעי|אנהייבן)$/.test(words)) return { kind: 'begin' };
  if (/^(?:pause|pause listening|mute|stop|פויזע|אפשטעלן)$/.test(words)) return { kind: 'pause' };
  if (/^(?:resume|continue|ווייטער)$/.test(words)) return { kind: 'resume' };
  if (/^(?:why(?: this(?: task)?| now| first)?|פארוואס)$/.test(words)) return { kind: 'why' };
  if (/^(?:repeat(?: that)?|say (?:it|that) again|נאכאמאל)$/.test(words)) return { kind: 'repeat' };
  if (/^(?:skip(?: this(?: task)?| for now)?|next(?: task)?|אויסלאזן)$/.test(words)) return { kind: 'skip' };
  if (/^(?:cancel|no|discard(?: it)?|never mind|nevermind|ניין|אוועקווארפן)$/.test(words)) return { kind: 'discard' };
  if (/^(?:save|save it|confirm|approve|באשטעטיקן)$/.test(words)) return { kind: 'confirm' };
  if (/^(?:not yet|(?:i )?(?:havent|have not|didnt|did not|never|couldnt|could not) (?:make (?:the )?call|call(?:ed)?)(?: |$)|no (?:call|attempt)|נאך נישט|איך האב נאך נישט גערופן)/.test(words)) return { kind: 'noAttempt' };
  if (/^(?:done|complete(?:d)?|finished|mark (?:it )?done|i (?:finished|did) it|פארטיק|געטאן)$/.test(words)) return { kind: 'complete' };
  const postponed = /^(?:snooze|remind me|postpone|defer|לייג אפ|אפלייגן)(?: until| to| for)?(?: |$)/.exec(words);
  if (postponed) return { kind: 'snooze', wall: dateWords(words.slice(postponed[0].length), g, '', task, zone) };
  if (task.logAction) {
    const call = callReply(words, g);
    if (call) {
      const { result, rest } = call;
      if (!rest) return { kind: 'call', result, wall: result.ends ? '' : instantToWall(result.nextDue, zone) };
      if (result.ends || /(?:\bor\b|\bmaybe\b|\bnot\b|\band\b)/.test(rest)) return { kind: 'unclear' };
      const time = rest.replace(/^(?:try(?: again)?|call(?: back)?|follow up|retry|פרוביר|רוף צוריק)(?: (?:on|at))? /, '');
      if (!/^(?:today|tomorrow|מארגן|היינט|at |אום |\d{4}-)/.test(time)) return { kind: 'unclear' };
      return { kind: 'call', result, wall: dateWords(time, g, '', task, zone) };
    }
  }
  if (draft && (draft.kind !== 'complete' || draft.followUp) && !draft.result?.ends) {
    const wall = dateWords(words, g, instantToWall(draft.at, zone), task, zone);
    if (wall) return { kind: 'date', wall };
  }
  return { kind: 'unclear' };
}

export function allowed(task: WorkTask, kind: Draft['kind'] | 'claim') {
  if (task.status !== 'open' || task.paused || !!task.actions.unsnooze_task) return false;
  if (kind === 'claim') return !!task.assignedRole && !!task.actions.claim_task;
  if (task.assignedRole) return false;
  if (kind === 'snooze') return !!task.actions.snooze_task;
  return !!task.actions.complete_task && (kind === 'call' ? !!task.logAction && !!task.actions[task.logAction] : !task.logAction);
}
