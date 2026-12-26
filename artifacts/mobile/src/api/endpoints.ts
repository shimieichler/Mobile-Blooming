/**
 * API contract (guide §10). The mock layer and the real client both implement
 * this interface, so switching is a config change (EXPO_PUBLIC_USE_MOCK).
 */
import type { ContactEdit } from '@/src/utils/contactEdit';
import type {
  CallResult,
  AssistantMessage,
  AssistantResponse,
  AutomationRule,
  Communication,
  Contact,
  Deal,
  Notification,
  Property,
  Settings,
  Task,
  TaskType,
  User,
} from '@/src/types';

export type ApiError = { code: string; message: string };

export type LoginResult = { token: string; user: User };
export type MeResult = { user: User; settings: Settings };

export type TaskListParams = { status?: 'open' | 'snoozed' | 'done' | 'all' };
export type TaskDetail = {
  task: Task;
  contact: Contact | null;
  property: Property | null;
  deal: Deal | null;
  rule: AutomationRule | null;
};
export type TaskPatch =
  | { status: 'done' }
  | { status: 'snoozed'; snoozedUntil: string }
  | { status: 'open' };
export type TaskPatchResult = { task: Task; nextTask?: Task };
export type CreateTaskInput = {
  title: string;
  type: TaskType;
  dueAt: string;
  relatedContactId?: string | null;
  relatedPropertyId?: string | null;
  description?: string | null;
};

export type TaskEdit = Pick<Task, 'type' | 'title' | 'description' | 'dueAt' | 'priorityBand'>;

export type ContactListParams = { q?: string; role?: string };
export type ContactDetail = {
  contact: Contact;
  properties: Property[];
  deals: Deal[];
  tasks: Task[];
};

export type SendSmsInput = { contactId: string; body: string };
export type CallLogInput = {
  contactId: string;
  outcome: CallResult;
  durationSec: number;
  note: string;
  startedAt: string;
  followUp: { type: TaskType; dueAt: string } | null;
  returnsCommunicationId?: string | null;
};
export type CallLogResult = { communication: Communication; followUpTask: Task | null };

export type InboxThread = {
  contactId: string;
  lastMessage: Communication;
  unreadCount: number;
};
export type InboxResult = { calls: Communication[]; threads: InboxThread[] };

export type PropertyDetail = {
  property: Property;
  owner: Contact | null;
  tenants: Contact[];
  tasks: Task[];
  deals: Deal[];
};

/** Lightweight lookup used by lists (names for related chips). */
export type Directory = {
  contacts: { id: string; name: string }[];
  properties: { id: string; street: string }[];
  users: { id: string; name: string; role: User['role'] }[];
  rules: AutomationRule[];
  /** Deals I own, and the full property records they reference (for Today's attention list). */
  myDeals: Deal[];
  myDealProperties: Property[];
};

export type AssistantQueryInput = { message: string };

export interface Api {
  // auth
  login(input: { userId: string }): Promise<LoginResult>;
  me(): Promise<MeResult>;
  logout(): Promise<void>;
  // tasks
  listTasks(params?: TaskListParams): Promise<Task[]>;
  getTask(id: string): Promise<TaskDetail>;
  patchTask(id: string, patch: TaskPatch): Promise<TaskPatchResult>;
  createTask(input: CreateTaskInput): Promise<Task>;
  updateTask(id: string, edit: TaskEdit): Promise<Task>;
  /** Take a task that is waiting for anyone in my role. */
  claimTask(id: string): Promise<Task>;
  // contacts
  listContacts(params?: ContactListParams): Promise<Contact[]>;
  getContact(id: string): Promise<ContactDetail>;
  updateContact(id: string, edit: ContactEdit): Promise<Contact>;
  listCommunications(contactId: string): Promise<Communication[]>;
  // communications
  sendSms(input: SendSmsInput): Promise<Communication>;
  retrySms(communicationId: string): Promise<Communication>;
  logCall(input: CallLogInput): Promise<CallLogResult>;
  markThreadRead(contactId: string): Promise<void>;
  getInbox(): Promise<InboxResult>;
  // notifications
  listNotifications(): Promise<Notification[]>;
  patchNotification(id: string, patch: { read: boolean }): Promise<Notification>;
  readAllNotifications(): Promise<void>;
  // properties
  getProperty(id: string): Promise<PropertyDetail>;
  // assistant
  assistantQuery(input: AssistantQueryInput): Promise<AssistantResponse>;
  assistantApply(input: { proposalId: string }): Promise<{ ok: true }>;
  getAssistantHistory(): Promise<AssistantMessage[]>;
  saveAssistantHistory(messages: AssistantMessage[]): Promise<void>;
  // misc
  directory(): Promise<Directory>;
  resetDemo(): Promise<void>;
}
