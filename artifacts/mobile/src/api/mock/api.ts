/**
 * Mock implementation of the API contract (guide §10) against the
 * AsyncStorage-backed store. Enforces the agent scoping rule from §5.
 */
import { NOT_CONTACTED } from '@/src/types';
import type {
  AssistantMessage,
  AssistantResponse,
  Communication,
  Contact,
  Notification,
  Task,
  User,
} from '@/src/types';
import { computePriority, isOverdue } from '@/src/utils/priority';
import { digitsOnly } from '@/src/utils/phone';
import type { Api, CallLogInput, InboxThread, TaskPatch } from '../endpoints';
import { REACHED } from '@/src/utils/callResults';
import { getState, newId, persist, resetState, type MockState } from './store';

const SESSION_KEY = 'br.mock.session';
let currentUserId: string | null = null;

const TOKEN_PREFIX = 'mock-token-';

function delay(min = 150, max = 400) {
  return new Promise<void>((r) => setTimeout(r, min + Math.random() * (max - min)));
}

class MockApiError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

const FAILURE_RATE = __DEV__ ? 0.02 : 0;
function maybeFail() {
  if (FAILURE_RATE > 0 && Math.random() < FAILURE_RATE) {
    throw new MockApiError('mock_failure', 'Simulated network failure');
  }
}

async function ctx(): Promise<{ s: MockState; me: User }> {
  const s = await getState();
  if (!currentUserId) {
    throw new MockApiError('unauthorized', 'Not signed in');
  }
  const me = s.users.find((u) => u.id === currentUserId);
  if (!me) throw new MockApiError('unauthorized', 'Not signed in');
  return { s, me };
}

/** Agent scoping (guide §5). */
function myTasks(s: MockState, me: User): Task[] {
  return s.tasks.filter(
    (t) => t.assigneeId === me.id || (t.assigneeId === null && t.assignedRole === 'agent'),
  );
}
function myContacts(s: MockState, me: User): Contact[] {
  return s.contacts.filter((c) => c.assignedAgentId === me.id);
}
function myContactIds(s: MockState, me: User): Set<string> {
  return new Set(myContacts(s, me).map((c) => c.id));
}
function myCommunications(s: MockState, me: User): Communication[] {
  const ids = myContactIds(s, me);
  return s.communications.filter((c) => ids.has(c.contactId));
}
function contactName(c: Contact) {
  return `${c.firstName} ${c.lastName}`;
}
function assertMyContact(s: MockState, me: User, id: string): Contact {
  const c = s.contacts.find((x) => x.id === id);
  if (!c || c.assignedAgentId !== me.id) throw new MockApiError('not_found', 'Contact not found');
  return c;
}

export function restoreMockSession(userId: string | null) {
  currentUserId = userId;
}
export { SESSION_KEY };

export const mockApi: Api = {
  async login({ userId }) {
    await delay();
    const s = await getState();
    const user = s.users.find((u) => u.id === userId);
    if (!user) throw new MockApiError('not_found', 'User not found');
    if (user.role !== 'agent') throw new MockApiError('agents_only', 'Agents only');
    currentUserId = user.id;
    return { token: TOKEN_PREFIX + user.id, user };
  },

  async me() {
    await delay(100, 200);
    const { s, me } = await ctx();
    return { user: me, settings: s.settings };
  },

  async logout() {
    currentUserId = null;
  },

  async listTasks(params) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const status = params?.status ?? 'all';
    const list = myTasks(s, me);
    if (status === 'all') return list;
    return list.filter((t) => t.status === status);
  },

  async getTask(id) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const task = myTasks(s, me).find((t) => t.id === id);
    if (!task) throw new MockApiError('not_found', 'Task not found');
    const deal = s.deals.find((d) => d.id === task.relatedDealId) ?? null;
    const property =
      s.properties.find((p) => p.id === (task.relatedPropertyId ?? deal?.propertyId)) ?? null;
    const contact = s.contacts.find((c) => c.id === task.relatedContactId) ?? null;
    const rule = s.rules.find((r) => r.id === task.originRuleId) ?? null;
    return { task, contact, property, deal, rule };
  },

  async patchTask(id, patch: TaskPatch) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const task = myTasks(s, me).find((t) => t.id === id);
    if (!task) throw new MockApiError('not_found', 'Task not found');
    const nowIso = new Date().toISOString();
    let nextTask: Task | undefined;
    if (patch.status === 'done') {
      task.status = 'done';
      task.completedAt = nowIso;
      task.snoozedUntil = null;
      if (task.nextTaskTemplate) {
        const tpl = task.nextTaskTemplate;
        const assigneeId = tpl.assignedRole === 'agent' ? me.id : null;
        nextTask = {
          ...task,
          id: newId('t'),
          title: tpl.title,
          description: null,
          assigneeId,
          assignedRole: tpl.assignedRole,
          dueAt: new Date(Date.now() + 2 * 24 * 3600 * 1000).toISOString(),
          status: 'open',
          snoozedUntil: null,
          attachments: [],
          signatureStatus: 'none',
          summary: null,
          origin: 'rule',
          nextTaskTemplate: null,
          completedAt: null,
          createdAt: nowIso,
        };
        s.tasks.unshift(nextTask);
        if (assigneeId === me.id) {
          s.notifications.unshift({
            id: newId('nt'),
            userId: me.id,
            type: 'new_task',
            title: `New task: ${nextTask.title}`,
            body: null,
            link: `/tasks/${nextTask.id}`,
            read: false,
            createdAt: nowIso,
          });
        }
      }
    } else if (patch.status === 'snoozed') {
      task.status = 'snoozed';
      task.snoozedUntil = patch.snoozedUntil;
      task.completedAt = null;
    } else {
      task.status = 'open';
      task.snoozedUntil = null;
      task.completedAt = null;
    }
    persist();
    return { task: { ...task }, nextTask };
  },

  async createTask(input) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const property = s.properties.find((p) => p.id === input.relatedPropertyId) ?? null;
    const pr = computePriority(null, property, s.settings);
    const task: Task = {
      id: newId('t'),
      title: input.title,
      description: input.description ?? null,
      type: input.type,
      assigneeId: me.id,
      assignedRole: 'agent',
      relatedContactId: input.relatedContactId ?? null,
      relatedPropertyId: input.relatedPropertyId ?? null,
      relatedDealId: null,
      relatedProjectId: null,
      dueAt: input.dueAt,
      ...pr,
      urgency: 'normal',
      status: 'open',
      snoozedUntil: null,
      attachments: [],
      signatureStatus: 'none',
      summary: null,
      origin: 'user',
      originRuleId: null,
      nextTaskTemplate: null,
      completedAt: null,
      createdAt: new Date().toISOString(),
    };
    s.tasks.unshift(task);
    persist();
    return task;
  },

  async updateTask(id, edit) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const task = myTasks(s, me).find((t) => t.id === id);
    if (!task) throw new MockApiError('not_found', 'Task not found');
    const updated: Task = { ...task, ...edit };
    s.tasks[s.tasks.indexOf(task)] = updated;
    persist();
    return updated;
  },

  async claimTask(id) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const task = s.tasks.find((t) => t.id === id);
    if (!task) throw new MockApiError('not_found', 'Task not found');
    if (task.assigneeId === me.id) return task;
    if (task.assigneeId) throw new MockApiError('already_claimed', 'Someone else claimed this task first');
    if (task.status === 'done') throw new MockApiError('not_open', 'Task is done');
    if (task.assignedRole !== me.role) throw new MockApiError('forbidden', 'This task is not on a queue you hold');
    const claimed: Task = { ...task, assigneeId: me.id, assignedRole: null };
    s.tasks[s.tasks.indexOf(task)] = claimed;
    persist();
    return claimed;
  },

  async listContacts(params) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    let list = myContacts(s, me);
    if (params?.role && params.role !== 'all') {
      list = list.filter((c) => c.roles.includes(params.role as Contact['roles'][number]));
    }
    const q = params?.q?.trim().toLowerCase();
    if (q) {
      const qd = digitsOnly(q);
      list = list.filter((c) => {
        const name = contactName(c).toLowerCase();
        if (name.includes(q)) return true;
        if (c.emails.some((e) => e.toLowerCase().includes(q))) return true;
        if (qd.length >= 3 && c.phones.some((p) => digitsOnly(p.number).includes(qd))) return true;
        return false;
      });
    }
    return list;
  },

  async pageContacts({ q, role, sort }) {
    const all = await mockApi.listContacts({ q, role: role === NOT_CONTACTED ? 'all' : role });
    const at = (c: Contact) => (c.lastContactedAt ? new Date(c.lastContactedAt).getTime() : 0);
    const items = all
      .filter((c) => role !== NOT_CONTACTED || !c.lastContactedAt)
      .sort((a, b) => (sort === 'name' ? `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`) : at(b) - at(a)))
      .map(({ id, firstName, lastName, roles, lastContactedAt, preferences }) => ({ id, firstName, lastName, roles, lastContactedAt, doNotContact: preferences.doNotContact }));
    return { items, nextCursor: null, total: items.length };
  },

  async getContact(id) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const contact = assertMyContact(s, me, id);
    const properties = s.properties.filter(
      (p) => p.ownerContactId === id || p.tenantContactIds.includes(id),
    );
    const deals = s.deals.filter((d) => d.partyContactIds.includes(id));
    const tasks = myTasks(s, me).filter((t) => t.relatedContactId === id);
    return { contact, properties, deals, tasks };
  },

  async updateContact(id, { doNotContact, ...fields }) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const contact = assertMyContact(s, me, id);
    const updated: Contact = { ...contact, ...fields, preferences: { ...contact.preferences, doNotContact } };
    s.contacts[s.contacts.indexOf(contact)] = updated;
    persist();
    return updated;
  },

  async listCommunications(contactId) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    assertMyContact(s, me, contactId);
    return s.communications
      .filter((c) => c.contactId === contactId)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  },

  async sendSms({ contactId, body }) {
    await delay(300, 700);
    const { s, me } = await ctx();
    const contact = assertMyContact(s, me, contactId);
    if (contact.preferences.doNotContact || !contact.preferences.channels.includes('sms')) {
      throw new MockApiError('opted_out', 'Contact opted out of SMS');
    }
    const failed = Math.random() < 0.08;
    const c: Communication = {
      id: newId('m'),
      contactId,
      userId: me.id,
      channel: 'sms',
      direction: 'out',
      at: new Date().toISOString(),
      durationSec: null,
      missed: false,
      returnedAt: null,
      body,
      subject: null,
      summary: null,
      transcript: null,
      recordingAvailable: false,
      status: failed ? 'failed' : 'sent',
      read: true,
      outcome: null,
    };
    s.communications.push(c);
    if (!failed) contact.lastContactedAt = c.at;
    persist();
    return c;
  },

  async retrySms(communicationId) {
    await delay(300, 600);
    const { s, me } = await ctx();
    const c = s.communications.find((x) => x.id === communicationId);
    if (!c) throw new MockApiError('not_found', 'Message not found');
    assertMyContact(s, me, c.contactId);
    c.status = 'sent';
    c.at = new Date().toISOString();
    persist();
    return { ...c };
  },

  async logCall(input: CallLogInput) {
    await delay();
    const { s, me } = await ctx();
    const contact = assertMyContact(s, me, input.contactId);
    const nowIso = new Date().toISOString();
    const communication: Communication = {
      id: newId('m'),
      contactId: input.contactId,
      userId: me.id,
      channel: 'call',
      direction: 'out',
      at: input.startedAt,
      durationSec: input.outcome === REACHED ? input.durationSec : 0,
      missed: false,
      returnedAt: null,
      body: null,
      subject: null,
      summary: input.note.trim() ? input.note.trim() : null,
      transcript: null,
      recordingAvailable: false,
      status: null,
      read: true,
      outcome: input.outcome,
    };
    s.communications.push(communication);
    if (input.outcome === REACHED) contact.lastContactedAt = nowIso;
    if (input.outcome === 'do_not_call') contact.preferences.doNotContact = true;
    // Mark missed inbound calls from this contact as returned
    for (const c of s.communications) {
      if (c.contactId === input.contactId && c.channel === 'call' && c.missed && !c.returnedAt) {
        c.returnedAt = nowIso;
        c.read = true;
      }
    }
    let followUpTask: Task | null = null;
    if (input.followUp && input.outcome !== 'do_not_call') {
      followUpTask = await mockApi.createTask({
        title: input.followUp.title,
        type: input.followUp.type,
        dueAt: input.followUp.dueAt,
        relatedContactId: contact.id,
        description: input.note.trim() || null,
      });
    }
    persist();
    return { communication, followUpTask };
  },

  async markThreadRead(contactId) {
    const { s, me } = await ctx();
    assertMyContact(s, me, contactId);
    for (const c of s.communications) {
      if (c.contactId === contactId && c.channel === 'sms') c.read = true;
    }
    persist();
  },

  async getInbox() {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const comms = myCommunications(s, me);
    const calls = comms
      .filter((c) => c.channel === 'call')
      .sort((a, b) => {
        const am = a.missed && !a.returnedAt ? 0 : 1;
        const bm = b.missed && !b.returnedAt ? 0 : 1;
        if (am !== bm) return am - bm;
        return new Date(b.at).getTime() - new Date(a.at).getTime();
      });
    const byContact = new Map<string, Communication[]>();
    for (const c of comms.filter((x) => x.channel === 'sms')) {
      const arr = byContact.get(c.contactId) ?? [];
      arr.push(c);
      byContact.set(c.contactId, arr);
    }
    const threads: InboxThread[] = [];
    for (const [contactId, msgs] of byContact) {
      msgs.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
      threads.push({
        contactId,
        lastMessage: msgs[0]!,
        unreadCount: msgs.filter((m) => m.direction === 'in' && !m.read).length,
      });
    }
    threads.sort((a, b) => {
      if ((a.unreadCount > 0) !== (b.unreadCount > 0)) return a.unreadCount > 0 ? -1 : 1;
      return new Date(b.lastMessage.at).getTime() - new Date(a.lastMessage.at).getTime();
    });
    return { calls, threads };
  },

  async listNotifications() {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    return s.notifications
      .filter((n) => n.userId === me.id)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async patchNotification(id, patch) {
    await delay(100, 200);
    const { s, me } = await ctx();
    const n = s.notifications.find((x) => x.id === id && x.userId === me.id);
    if (!n) throw new MockApiError('not_found', 'Notification not found');
    n.read = patch.read;
    persist();
    return { ...n } as Notification;
  },

  async readAllNotifications() {
    await delay(100, 200);
    const { s, me } = await ctx();
    for (const n of s.notifications) if (n.userId === me.id) n.read = true;
    persist();
  },

  async getProperty(id) {
    await delay();
    maybeFail();
    const { s, me } = await ctx();
    const property = s.properties.find((p) => p.id === id);
    if (!property) throw new MockApiError('not_found', 'Property not found');
    const mine = myContactIds(s, me);
    const owner = s.contacts.find((c) => c.id === property.ownerContactId) ?? null;
    const tenants = s.contacts.filter((c) => property.tenantContactIds.includes(c.id));
    const deals = s.deals.filter((d) => d.propertyId === id);
    const tasks = myTasks(s, me).filter(
      (t) =>
        t.status !== 'done' &&
        (t.relatedPropertyId === id || deals.some((d) => d.id === t.relatedDealId)),
    );
    return {
      property,
      owner: owner && mine.has(owner.id) ? owner : owner ? { ...owner } : null,
      tenants,
      tasks,
      deals,
    };
  },

  async assistantQuery({ message }) {
    await delay(900, 1600);
    const { s, me } = await ctx();
    return cannedAnswer(message, s, me);
  },

  async assistantApply({ proposalId }) {
    await delay();
    const { s } = await ctx();
    if (proposalId === 'prop_weiss_budget') {
      const c = s.contacts.find((x) => x.id === 'c1');
      if (c?.investorProfile) c.investorProfile.budgetMax = 1300000;
    }
    s.appliedProposals.push(proposalId);
    persist();
    return { ok: true };
  },

  async getAssistantHistory() {
    const { s, me } = await ctx();
    return s.assistantHistory[me.id] ?? [];
  },

  async saveAssistantHistory(messages: AssistantMessage[]) {
    const { s, me } = await ctx();
    s.assistantHistory[me.id] = messages.slice(-50);
    persist();
  },

  async directory() {
    const { s, me } = await ctx();
    const mine = myContacts(s, me);
    const taskContactIds = new Set(myTasks(s, me).map((t) => t.relatedContactId));
    const contacts = s.contacts
      .filter((c) => c.assignedAgentId === me.id || taskContactIds.has(c.id))
      .map((c) => ({ id: c.id, name: contactName(c) }));
    void mine;
    const myDeals = s.deals.filter((d) => d.ownerUserId === me.id);
    const dealPropIds = new Set(myDeals.map((d) => d.propertyId));
    return {
      contacts,
      properties: s.properties.map((p) => ({ id: p.id, street: p.address.street })),
      users: s.users.map((u) => ({ id: u.id, name: u.name, role: u.role })),
      rules: s.rules,
      myDeals,
      myDealProperties: s.properties.filter((p) => dealPropIds.has(p.id)),
    };
  },

  async resetDemo() {
    await resetState();
  },
};

export async function listMockAgents(): Promise<User[]> {
  const s = await getState();
  return s.users.filter((u) => u.role === 'agent');
}

// ---- Assistant canned answers (Phase 1) ----
function cannedAnswer(message: string, s: MockState, me: User): AssistantResponse {
  const m = message.toLowerCase();
  const myC = myContacts(s, me);
  if (m.includes('forest') || m.includes('fit') || m.includes('investor')) {
    const p = s.properties.find((x) => x.id === 'p1')!;
    const price = p.verifiedData.price ?? p.mlsData.price ?? 0;
    const fits = myC.filter(
      (c) =>
        c.investorProfile &&
        (c.investorProfile.budgetMax ?? 0) >= price * 0.9 &&
        (c.investorProfile.budgetMin ?? 0) <= price &&
        !c.preferences.doNotContact,
    );
    return {
      type: 'records',
      text: `${fits.length} of your investors fit 14 Forest Rd at $${price.toLocaleString('en-US')} (two-family, Monroe). Ranked by budget fit and strategy.`,
      records: fits.map((c) => ({
        kind: 'contact' as const,
        id: c.id,
        title: contactName(c),
        subtitle: `${c.investorProfile!.strategy ?? ''} · up to $${(c.investorProfile!.budgetMax ?? 0).toLocaleString('en-US')}`,
      })),
    };
  }
  if (m.includes('overdue') || m.includes('today')) {
    const now = Date.now();
    const overdue = myTasks(s, me).filter(
      (t) => isOverdue(t, now),
    );
    return {
      type: 'records',
      text: overdue.length
        ? `You have ${overdue.length} overdue task${overdue.length === 1 ? '' : 's'}. The highest priority is "${overdue[0]!.title}".`
        : 'Nothing is overdue. Your next due task is listed below.',
      records: overdue.slice(0, 5).map((t) => ({
        kind: 'task' as const,
        id: t.id,
        title: t.title,
        subtitle: t.priorityBand === 'high' ? 'High priority' : t.priorityBand === 'normal' ? 'Normal priority' : 'Low priority',
      })),
    };
  }
  if (m.includes('weiss') || m.includes('summar') || m.includes('last call')) {
    const call = s.communications
      .filter((c) => c.contactId === 'c1' && c.channel === 'call' && c.summary)
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())[0];
    return {
      type: 'proposal',
      text: call
        ? `Last call with Moshe Weiss: ${call.summary} Based on this, I suggest updating his investor profile.`
        : 'No summarized calls with the Weiss family yet.',
      proposal: {
        id: 'prop_weiss_budget',
        title: 'Set max budget for Moshe Weiss to $1,300,000',
        description: 'He said he can close with cash if the price is under $1.3M. Current max budget is $1,400,000.',
        applied: s.appliedProposals.includes('prop_weiss_budget'),
      },
    };
  }
  if (m.includes('listing') || m.includes('attention') || m.includes('week')) {
    const low = s.properties.filter((p) => p.status === 'active' && p.attentionScore < 30);
    const expiring = s.properties.filter(
      (p) =>
        p.exclusivityEndsAt &&
        new Date(p.exclusivityEndsAt).getTime() - Date.now() <
          s.settings.followUpTimeframes.exclusivityWarningDays * 24 * 3600 * 1000,
    );
    const recs = [...expiring, ...low.filter((p) => !expiring.includes(p))];
    return {
      type: 'records',
      text: `${recs.length} listings need attention this week: ${expiring.length} with exclusivity ending soon and ${low.length} with low activity.`,
      records: recs.map((p) => ({
        kind: 'property' as const,
        id: p.id,
        title: p.address.street,
        subtitle: expiring.includes(p) ? 'Exclusivity ending soon' : 'Low attention',
      })),
    };
  }
  return { type: 'text', text: '__NOTICE__' };
}
