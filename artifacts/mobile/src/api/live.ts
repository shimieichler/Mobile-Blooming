/**
 * The web platform's own API (/api/app), for the signed-in member. The platform decides what each person may see and
 * do; nothing here filters or grants anything.
 */
import { randomUUID } from 'expo-crypto';
import { fetch as liveFetch } from 'expo/fetch';
import { PLATFORM_URL } from '@/src/store/authConfig';
import type { CallResult, Communication, Contact, Task } from '@/src/types';
import type { Api, ContactPageParams, ContactSummary } from './endpoints';

const TIMEOUT_MS = 20_000;
const PAGE = 200;
const CONTACT_PAGE = 50;
const DONE_SHOWN = 50;

let getToken: () => Promise<string | null> = async () => null;
let onEnded: () => void = () => undefined;
let memberId: string | null = null;
/** The signed-in member: where each request's token comes from, whose tasks are mine, and what to do when
 * the platform says the session has ended. Null when signed out. */
export function setLiveSession(session: { memberId: string; getToken: () => Promise<string | null>; onEnded: () => void } | null) {
  getToken = session?.getToken ?? (async () => null);
  onEnded = session?.onEnded ?? (() => undefined);
  memberId = session?.memberId ?? null;
}
function me(): string {
  if (!memberId) throw new HttpError(401, 'unauthorized', 'Not signed in');
  return memberId;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** What the platform says about each refused field. */
    readonly fields: Record<string, string> = {},
    /** What a refused stage move is about: the stages, or the fields it needs first. */
    readonly detail?: unknown,
  ) {
    super(message);
  }
}

/** Told each sentence of a spoken answer while the rest is still being written. */
export type Hear = (sentence: string) => void;
const LINES = 'application/x-ndjson';
/** An answer that comes a line at a time: `say` lines, then the whole answer, or why there is none. */
async function readLines(body: ReadableStream<Uint8Array>, hear: Hear): Promise<unknown> {
  const reader = body.getReader();
  let left: number[] = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) throw new HttpError(503, 'cut_off', 'The answer was cut off');
    // A letter can arrive in two halves, so only whole lines are read as words.
    for (const byte of value) {
      if (byte !== 10) {
        left.push(byte);
        continue;
      }
      const line = JSON.parse(new TextDecoder().decode(Uint8Array.from(left))) as { say?: string; done?: unknown; failed?: number; error?: { code?: string; message?: string } };
      left = [];
      if (line.say) hear(line.say);
      else if (line.failed) throw new HttpError(line.failed, line.error?.code ?? 'http_error', line.error?.message ?? `HTTP ${line.failed}`);
      else if ('done' in line) return line.done;
    }
  }
}

export async function request<T>(method: 'GET' | 'POST', path: string, body?: unknown, headers: Record<string, string> = {}, waitMs = TIMEOUT_MS, hear?: Hear): Promise<T> {
  const token = await getToken();
  if (!token) throw new HttpError(401, 'unauthorized', 'Not signed in');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), waitMs);
  try {
    const url = `${PLATFORM_URL}/api/app${path}`;
    const sent = {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(hear ? { Accept: LINES } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    };
    // Only this one can read an answer while it arrives.
    const res = await (hear ? liveFetch(url, sent) : fetch(url, sent));
    if (hear && res.body && res.headers.get('content-type')?.startsWith(LINES)) return (await readLines(res.body as ReadableStream<Uint8Array>, hear)) as T;
    const data = (await res.json().catch(() => null)) as T & { code?: string; message?: string; fields?: Record<string, string>; detail?: unknown };
    const code = res.status === 202 ? 'needs_approval' : data?.fields?.confirm ? 'needs_confirm' : (data?.code ?? 'http_error');
    if (res.status === 401) onEnded();
    if (!res.ok || res.status === 202) throw new HttpError(res.status, code, data?.message ?? `HTTP ${res.status}`, data?.fields, data?.detail);
    return data;
  } finally {
    clearTimeout(timer);
  }
}
/** `proposed`: the change was suggested by the agent and confirmed by the person, which the platform keeps on record. */
export const action = <T>(name: string, inputs: unknown, proposed?: { source: 'ai'; reason: string }, waitMs?: number, key: string = randomUUID(), hear?: Hear) => request<T>('POST', `/actions/${name}`, { inputs, ...(proposed ? { proposed } : {}) }, { 'Idempotency-Key': key }, waitMs, hear);

// ---------- what the platform sends ----------
type Ref = { type: string; id: string; title: string };
type TaskWire = {
  id: string;
  version: number;
  type: { key: string };
  title: string;
  description: string | null;
  parent: Ref | null;
  assigneeId: string | null;
  assigneeName: string | null;
  assignedRole: { key: string } | null;
  status: string;
  dueAt: string | null;
  snoozedUntil: string | null;
  overdue: boolean;
  priority: { key: string };
  completedAt: string | null;
  createdByName: string | null;
  createdAt: string;
  actions: { complete_task: boolean; snooze_task: boolean; claim_task: boolean; update_task: boolean; reopen_task: boolean };
};
type Cell = string | number | boolean | null | { id?: string | null; key?: string; label?: string | null; title?: string; type?: string };
type Row = { id: string; version?: number; cells: Record<string, Cell | Cell[]> };
type Page<T> = { items: T[]; nextCursor?: string | null };
type RowPage = { rows: Row[]; nextCursor: string | null; total?: number };
type Filter = { field: string; op: string; value?: unknown };
type ContactWire = {
  id: string;
  version: number;
  firstName: string;
  lastName: string;
  company: string | null;
  contactType: string[];
  source: string;
  sourceDetail: string | null;
  language: string;
  address: { street: string | null; city: string | null; state: string | null; zip: string | null };
  tags: string[];
  phoneNumbers: { id: string; e164: string; kindLabel: string; isPrimary: boolean }[];
  emailAddresses: { id: string; email: string }[];
  doNotContact: boolean;
  assignedAgentId: string | null;
  links: { other: { type: string; id: string } }[];
  createdAt: string;
};

const query = (body: Record<string, unknown>) => request<RowPage>('POST', '/views/query', body);
const view = (entity: string, columns: string[], filters: Filter[], sort: { field: string; dir: 'asc' | 'desc' }[] = []) => ({ entity, columns, filters, sort });
const text = (row: Row, field: string) => {
  const cell = row.cells[field];
  return typeof cell === 'string' ? cell : null;
};
/** A date cell. Computed ones come as "2026-10-27 14:00:00+00", which phones cannot read. */
const date = (row: Row, field: string) => text(row, field)?.replace(' ', 'T').replace(/([+-]\d{2})$/, '$1:00') ?? null;
const obj = (row: Row, field: string) => {
  const cell = row.cells[field];
  return cell && typeof cell === 'object' && !Array.isArray(cell) ? cell : null;
};
/** A choice cell's key, whichever way it is served. */
const keyOf = (cell: Cell | Cell[] | undefined) => (typeof cell === 'string' ? cell : cell && typeof cell === 'object' && !Array.isArray(cell) ? (cell.key ?? null) : null);

// ---------- tasks ----------
// Keys (types, priorities, sources, cities) are the platform's own lists; their words come from src/platform.
function toTask(t: TaskWire): Task {
  return {
    ...blankTask,
    id: t.id,
    version: t.version,
    title: t.title,
    description: t.description,
    type: t.type.key as Task['type'],
    assigneeId: t.assigneeId,
    assigneeName: t.assigneeName,
    assignedRole: (t.assignedRole?.key ?? null) as Task['assignedRole'],
    relatedContactId: t.parent?.type === 'contact' ? t.parent.id : null,
    relatedTitle: t.parent?.title ?? null,
    dueAt: t.dueAt,
    overdue: t.overdue,
    priorityBand: t.priority.key as Task['priorityBand'],
    // Snoozing keeps the platform's status open and sets a date; a skipped task is closed.
    status: t.status !== 'open' ? 'done' : t.snoozedUntil && Date.parse(t.snoozedUntil) > Date.now() ? 'snoozed' : 'open',
    snoozedUntil: t.snoozedUntil,
    completedAt: t.completedAt,
    createdAt: t.createdAt,
    createdByName: t.createdByName,
    can: { complete: t.actions.complete_task, snooze: t.actions.snooze_task, claim: t.actions.claim_task, edit: t.actions.update_task, reopen: t.actions.reopen_task },
  };
}
const blankTask = {
  relatedPropertyId: null,
  relatedDealId: null,
  relatedProjectId: null,
  priorityScore: 0,
  urgency: 'normal',
  attachments: [],
  signatureStatus: 'none',
  summary: null,
  origin: 'user',
  originRuleId: null,
  nextTaskTemplate: null,
} satisfies Partial<Task>;

const TASK_COLUMNS = ['title', 'description', 'type', 'due_at', 'parent', 'assignee', 'priority', 'status', 'snoozed_until', 'completed_at', 'created_at'];
function rowToTask(row: Row, status: Task['status']): Task {
  const parent = obj(row, 'parent');
  const assignee = obj(row, 'assignee');
  return {
    ...blankTask,
    id: row.id,
    version: row.version,
    title: text(row, 'title') ?? '',
    description: text(row, 'description'),
    type: keyOf(row.cells.type) as Task['type'],
    assigneeId: assignee?.id ?? null,
    assigneeName: assignee?.label ?? null,
    assignedRole: null,
    relatedContactId: parent?.type === 'contact' ? (parent.id ?? null) : null,
    relatedTitle: parent?.title ?? parent?.label ?? null,
    dueAt: date(row, 'due_at'),
    priorityBand: (keyOf(row.cells.priority) ?? 'normal') as Task['priorityBand'],
    status,
    snoozedUntil: date(row, 'snoozed_until'),
    completedAt: date(row, 'completed_at'),
    createdAt: date(row, 'created_at') ?? '',
  };
}

async function taskPages(params: string): Promise<Task[]> {
  const out: Task[] = [];
  let cursor: string | null | undefined;
  do {
    const page: Page<TaskWire> = await request('GET', `/tasks?${params}&limit=${PAGE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    out.push(...page.items.map(toTask));
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

/** The shared tasks waiting in one of the office's queues, as this person may see them. */
export const queueTasks = (queue: string) => taskPages(`view=queue&queue=${encodeURIComponent(queue)}`);

/** The tasks a list shows once, in the order given. */
const once = (tasks: Task[]) => [...new Map(tasks.map((t) => [t.id, t])).values()];

async function myTasks(): Promise<Task[]> {
  const mine: Filter = { field: 'assignee', op: 'in', value: [me()] };
  const [open, queue, snoozed, done] = await Promise.all([
    // The platform's own My tasks and My queues, in its order.
    taskPages('view=mine'),
    taskPages('view=queue&status=open'),
    query({ view: view('task', TASK_COLUMNS, [mine, { field: 'status', op: 'in', value: ['open'] }, { field: 'snoozed', op: 'is_true' }]), limit: PAGE }),
    query({ view: view('task', TASK_COLUMNS, [mine, { field: 'status', op: 'in', value: ['done'] }], [{ field: 'completed_at', dir: 'desc' }]), limit: DONE_SHOWN }),
  ]);
  const ranked = once([...open, ...queue]).map((t, rank) => ({ ...t, rank }));
  return once([...ranked, ...snoozed.rows.map((r) => rowToTask(r, 'snoozed')), ...done.rows.map((r) => rowToTask(r, 'done'))]);
}

// ---------- contacts ----------
function toContact(c: ContactWire, lastContactedAt: string | null): Contact {
  return {
    id: c.id,
    version: c.version,
    firstName: c.firstName,
    lastName: c.lastName,
    company: c.company,
    roles: c.contactType as Contact['roles'],
    phones: c.phoneNumbers.map((p) => ({ id: p.id, label: p.kindLabel, number: p.e164, primary: p.isPrimary })),
    emails: c.emailAddresses.map((e) => e.email),
    emailIds: c.emailAddresses.map((e) => e.id),
    address: Object.values(c.address).some(Boolean) ? { street: c.address.street, city: c.address.city as NonNullable<Contact['address']>['city'], state: c.address.state, zip: c.address.zip } : null,
    language: c.language as Contact['language'],
    tags: c.tags,
    preferences: { doNotContact: c.doNotContact, channels: [], topics: [] },
    investorProfile: null,
    assignedAgentId: c.assignedAgentId,
    source: c.source as Contact['source'],
    sourceDetail: c.sourceDetail,
    lastContactedAt,
    aiNotes: [],
    portalLink: null,
    createdAt: c.createdAt,
  };
}

const CONTACT_COLUMNS = ['first_name', 'last_name', 'contact_type', 'last_call_at', 'do_not_contact'];
function toSummary(row: Row): ContactSummary {
  const types = row.cells.contact_type;
  return {
    id: row.id,
    firstName: text(row, 'first_name') ?? '',
    lastName: text(row, 'last_name') ?? '',
    roles: (Array.isArray(types) ? types : []).map(keyOf).filter((k): k is string => !!k) as Contact['roles'],
    lastContactedAt: date(row, 'last_call_at'),
    doNotContact: row.cells.do_not_contact === true,
  };
}

async function contactPage(p: ContactPageParams, limit = CONTACT_PAGE) {
  const sort = [{ field: 'last_name', dir: 'asc' as const }, { field: 'first_name', dir: 'asc' as const }];
  const page = await query({ view: view('contact', CONTACT_COLUMNS, [], sort), limit, ...(p.q ? { search: p.q } : {}), ...(p.cursor ? { cursor: p.cursor } : {}) });
  return { items: page.rows.map(toSummary), nextCursor: page.nextCursor, total: page.total ?? null };
}

const contactWire = (id: string) => request<ContactWire>('GET', `/contacts/${id}`);
/** When the contact was last called: the platform computes it for lists. */
async function lastCall(id: string): Promise<string | null> {
  const page = await query({ view: view('contact', ['last_call_at'], [{ field: 'self', op: 'in', value: [id] }]), limit: 1 });
  return page.rows[0] ? date(page.rows[0], 'last_call_at') : null;
}

const CALL_COLUMNS = ['when', 'outcome', 'duration'];
const toCall = (row: Row, contactId: string): Communication => ({
  id: row.id,
  contactId,
  userId: null,
  channel: 'call',
  direction: 'out',
  at: date(row, 'when') ?? '',
  durationSec: typeof row.cells.duration === 'number' ? row.cells.duration : null,
  missed: false,
  returnedAt: null,
  body: null,
  subject: null,
  summary: null,
  transcript: null,
  recordingAvailable: false,
  status: null,
  read: true,
  outcome: keyOf(row.cells.outcome) as CallResult | null,
});

/** Only what changed between two versions of a form. */
function changed<T extends Record<string, unknown>>(next: T, was: T): Partial<T> {
  return Object.fromEntries(Object.entries(next).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k]))) as Partial<T>;
}
const contactFields = (c: Pick<Contact, 'firstName' | 'lastName' | 'company' | 'roles' | 'language' | 'address' | 'sourceDetail'>, doNotContact: boolean) => ({
  first_name: c.firstName,
  last_name: c.lastName,
  company: c.company,
  contact_type: c.roles,
  language: c.language,
  street: c.address?.street ?? null,
  city: c.address?.city ?? null,
  state: c.address?.state ?? null,
  zip: c.address?.zip ?? null,
  source_detail: c.sourceDetail,
  do_not_contact: doNotContact,
});

export const liveApi: Api = {
  listTasks: myTasks,
  async getTask(id) {
    const [task, row] = await Promise.all([
      request<TaskWire>('GET', `/tasks/${id}`),
      query({ view: view('task', ['call_person'], [{ field: 'self', op: 'in', value: [id] }]), limit: 1 }),
    ]);
    const person = task.parent?.type === 'contact' ? task.parent.id : row.rows[0] ? obj(row.rows[0], 'call_person')?.id : null;
    // Someone may see a task without seeing its contact.
    const contact = person ? await contactWire(person).catch((e) => (e instanceof HttpError && (e.status === 403 || e.status === 404) ? null : Promise.reject(e))) : null;
    return { task: toTask(task), contact: contact && toContact(contact, null), property: null, deal: null, rule: null };
  },
  async patchTask(id, patch) {
    if (patch.status === 'done') {
      const r = await action<{ task: TaskWire; followUp: TaskWire | null }>('complete_task', { taskId: id, ...(patch.version ? { version: patch.version } : {}), ...(patch.withChildren ? { confirm: true } : {}) });
      return { task: toTask(r.task), nextTask: r.followUp ? toTask(r.followUp) : undefined };
    }
    if (patch.status === 'snoozed') return { task: toTask(await action<TaskWire>('snooze_task', { taskId: id, until: patch.snoozedUntil, version: patch.version })) };
    return { task: toTask(await action<TaskWire>('reopen_task', { taskId: id })) };
  },
  async createTask(input) {
    const task = await action<TaskWire>('create', {
      entity: 'task',
      values: {
        typeKey: input.type,
        title: input.title,
        dueAt: input.dueAt,
        ...(input.startAt ? { startAt: input.startAt } : {}),
        assigneeMemberId: me(),
        ...(input.description ? { description: input.description } : {}),
        ...(input.relatedContactId ? { parent: { type: 'contact', id: input.relatedContactId } } : {}),
      },
    });
    return toTask(task);
  },
  async updateTask(id, edit, base) {
    const { type, title, description, dueAt, priorityBand } = base;
    const { priorityBand: priority, ...rest } = changed(edit, { type, title, description, dueAt, priorityBand });
    return toTask(await action<TaskWire>('update_task', { taskId: id, version: base.version, ...rest, ...(priority ? { priority } : {}) }));
  },
  claimTask: async (id) => toTask(await action<TaskWire>('claim_task', { taskId: id })),

  pageContacts: (p) => contactPage(p),
  async getContact(id) {
    const [wire, last, own] = await Promise.all([contactWire(id), lastCall(id), taskPages(`entityType=contact&entityId=${id}`)]);
    const records = wire.links.filter((l) => l.other.type === 'record').map((l) => l.other.id);
    const theirs = await Promise.all([...new Set(records)].map((r) => taskPages(`entityType=record&entityId=${r}`)));
    return { contact: toContact(wire, last), properties: [], deals: [], tasks: once([...own, ...theirs.flat()]) };
  },
  async updateContact(id, edit, base) {
    const fields = changed(contactFields(edit, edit.doNotContact), contactFields(base, base.preferences.doNotContact));
    const numbers = base.phones.map((p) => p.number);
    const samePhones = JSON.stringify(edit.phones.map((p) => p.number)) === JSON.stringify(numbers);
    const sameEmails = JSON.stringify(edit.emails) === JSON.stringify(base.emails);
    const wire = await action<ContactWire>('edit_contact', {
      contactId: id,
      version: base.version,
      fields,
      ...(samePhones ? {} : { phones: { before: base.phones.map((p) => p.id), after: edit.phones.map((p) => ({ ...(p.id ? { id: p.id } : {}), value: p.number })) } }),
      ...(sameEmails
        ? {}
        : {
            emails: {
              before: base.emailIds ?? [],
              after: edit.emails.map((value) => {
                const at = base.emails.indexOf(value);
                return { ...(at >= 0 ? { id: base.emailIds?.[at] } : {}), value };
              }),
            },
          }),
    });
    return toContact(wire, base.lastContactedAt);
  },
  async listCommunications(contactId) {
    const page = await query({
      view: view('call', CALL_COLUMNS, [{ field: 'contact', op: 'in', value: [contactId] }, { field: 'stage', op: 'equals', value: 'result' }], [{ field: 'when', dir: 'desc' }]),
      limit: PAGE,
    });
    return page.rows.map((r) => toCall(r, contactId));
  },
  async logCall(input) {
    const reached = input.durationSec > 0;
    const logged = await action<{ callId: string }>('log_call', {
      phoneId: input.phoneId,
      resultKey: input.outcome,
      ...(reached ? { durationSec: input.durationSec } : {}),
      ...(input.note.trim() ? { notes: input.note.trim() } : {}),
      ...(input.taskId ? { taskId: input.taskId } : {}),
    });
    const communication: Communication = { ...toCall({ id: logged.callId, cells: { when: new Date().toISOString(), outcome: input.outcome, duration: reached ? input.durationSec : null } }, input.contactId), summary: input.note.trim() || null };
    if (!input.followUp) return { communication, followUpTask: null };
    // The call is saved by now: a follow-up that fails must not make the person log the call twice.
    const followUpTask = await liveApi
      .createTask({ title: input.followUp.title, type: input.followUp.type, dueAt: input.followUp.dueAt, relatedContactId: input.contactId, description: input.note.trim() || null })
      .catch(() => null);
    return { communication, followUpTask, followUpFailed: !followUpTask };
  },

  async directory() {
    const { options } = await request<{ options?: { items: { key: string; label: string }[] } }>('POST', '/views/query', { view: view('task', ['title'], []), optionsFor: { field: 'assignee' } });
    return { contacts: [], properties: [], users: (options?.items ?? []).map((o) => ({ id: o.key, name: o.label })), rules: [], myDeals: [], myDealProperties: [] };
  },
};
