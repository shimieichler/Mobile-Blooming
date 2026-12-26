/** What the screens ask for; the web platform (live.ts) answers. */
import type { ContactEdit } from '@/src/utils/contactEdit';
import type {
  CallResult,
  AutomationRule,
  Communication,
  Contact,
  Deal,
  Property,
  Task,
  TaskType,
} from '@/src/types';

export type ApiError = { code: string; message: string };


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
  /** Its time on the calendar. */
  startAt?: string;
  relatedContactId?: string | null;
  description?: string | null;
};

export type TaskEdit = Pick<Task, 'type' | 'title' | 'description' | 'dueAt' | 'priorityBand'>;

/** What a contact list shows; the full contact is read when it opens. */
export type ContactSummary = Pick<Contact, 'id' | 'firstName' | 'lastName' | 'roles' | 'lastContactedAt'> & { doNotContact: boolean };
export type ContactPageParams = { q?: string; cursor?: string | null };
export type ContactPage = { items: ContactSummary[]; nextCursor: string | null; total: number | null };
export type ContactDetail = {
  contact: Contact;
  properties: Property[];
  deals: Deal[];
  tasks: Task[];
};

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

export interface Api {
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
  pageContacts(params: ContactPageParams): Promise<ContactPage>;
  getContact(id: string): Promise<ContactDetail>;
  /** `base`: the saved contact the form started from. */
  updateContact(id: string, edit: ContactEdit, base: Contact): Promise<Contact>;
  listCommunications(contactId: string): Promise<Communication[]>;
  // communications
  logCall(input: CallLogInput): Promise<CallLogResult>;
  // misc
  directory(): Promise<Directory>;
}
