/**
 * What the screens ask for. The demo data (mock/) and the web platform (live.ts) both implement it; the app uses the
 * platform when real sign-in is set up (src/store/authConfig.ts).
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
  /** `withChildren`: also complete its open checklist tasks. */
  | { status: 'done'; version?: number; withChildren?: boolean }
  | { status: 'snoozed'; snoozedUntil: string; version?: number }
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
/** What a contact list shows; the full contact is read when it opens. */
export type ContactSummary = Pick<Contact, 'id' | 'firstName' | 'lastName' | 'roles' | 'lastContactedAt'> & { doNotContact: boolean };
export type ContactPageParams = ContactListParams & { sort: 'last' | 'name'; cursor?: string | null };
export type ContactPage = { items: ContactSummary[]; nextCursor: string | null; total: number | null };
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
  followUp: { type: TaskType; dueAt: string; title: string } | null;
  /** The number called, and the task the call was made from. */
  phoneId?: string;
  taskId?: string | null;
  returnsCommunicationId?: string | null;
};
export type CallLogResult = { communication: Communication; followUpTask: Task | null; followUpFailed?: boolean };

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
  users: { id: string; name: string }[];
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
  /** `base`: the saved task the form started from. */
  updateTask(id: string, edit: TaskEdit, base: Task): Promise<Task>;
  /** Take a task that is waiting for anyone in my role. */
  claimTask(id: string): Promise<Task>;
  // contacts
  listContacts(params?: ContactListParams): Promise<Contact[]>;
  pageContacts(params: ContactPageParams): Promise<ContactPage>;
  getContact(id: string): Promise<ContactDetail>;
  /** `base`: the saved contact the form started from. */
  updateContact(id: string, edit: ContactEdit, base: Contact): Promise<Contact>;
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
