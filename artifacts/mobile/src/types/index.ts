/**
 * Data model — mirrors the web platform's zod schemas (guide §5).
 * Replace this file with the web app's src/lib/types.ts when it is available;
 * keep enum values and field names identical.
 */
import { z } from 'zod';

export const UserRole = z.enum(['admin', 'manager', 'office', 'secretary', 'agent']);
export type UserRole = z.infer<typeof UserRole>;

export const UserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  role: UserRole,
  phone: z.string().nullable().default(null),
  language: z.enum(['en', 'yi']).default('en'),
});
export type User = z.infer<typeof UserSchema>;

// The web platform's contact types (seed/choices.json contact_type).
export const ContactRole = z.enum([
  'seller',
  'buyer',
  'buyers_agent',
  'vendor',
  'tenant',
  'investor',
  'renter',
  'property_manager',
]);
export type ContactRole = z.infer<typeof ContactRole>;

/** Contacts filter that is not a contact type: nobody has reached them yet. */
export const NOT_CONTACTED = 'not_contacted';

// The web platform's sources (seed/sources.json).
export const ContactSource = z.enum([
  'fsbo_sign',
  'referral',
  'expired',
  'long_tenure',
  'map_extraction',
  'website',
  'cold_call',
  'address_list',
  'manual',
  'import',
]);
export const Channel = z.enum(['call', 'sms', 'email', 'chat']);
export type Channel = z.infer<typeof Channel>;

export const BroadcastTopic = z.enum([
  'christmas',
  'jewish_holidays',
  'storm_updates',
  'property_opportunities',
  'general_updates',
]);

export const PhoneSchema = z.object({
  /** The platform's id for the number (none in demo mode). */
  id: z.string().optional(),
  label: z.string(),
  number: z.string(), // E.164
  primary: z.boolean().default(false),
});

// The languages a contact may speak (seed/choices.json contact_languages); the app itself stays en/yi.
export const ContactLanguage = z.enum([
  'en',
  'yi',
  'he',
  'es',
  'ru',
]);

// The web platform's cities (seed/choices.json cities).
export const ContactCity = z.enum(['monroe', 'kiryas_joel', 'blooming_grove', 'chester']);

export const ContactAddressSchema = z.object({
  street: z.string().nullable(),
  city: ContactCity.nullable(),
  state: z.string().nullable(),
  zip: z.string().nullable(),
});

export const AiNoteSchema = z.object({
  id: z.string(),
  text: z.string(),
  source: z.enum(['call', 'sms', 'email', 'manual']),
  createdAt: z.string(),
});

// The web platform's property types (seed/choices.json property_types).
export const PropertyType = z.enum([
  'single_family',
  'single_family_accessory',
  'two_family',
  'multi_family',
  'condo',
  'townhouse',
  'land',
]);

export const InvestorProfileSchema = z.object({
  budgetMin: z.number().nullable(),
  budgetMax: z.number().nullable(),
  strategy: z.string().nullable(),
  financing: z.string().nullable(),
  locations: z.array(z.string()),
  propertyTypes: z.array(PropertyType),
  timing: z.string().nullable(),
  pastPurchases: z.array(z.string()),
});
export type InvestorProfile = z.infer<typeof InvestorProfileSchema>;

export const ContactSchema = z.object({
  id: z.string(),
  /** The saved version an edit starts from (none in demo mode). */
  version: z.number().optional(),
  firstName: z.string(),
  lastName: z.string(),
  company: z.string().nullable(),
  roles: z.array(ContactRole),
  phones: z.array(PhoneSchema),
  emails: z.array(z.string()),
  /** The platform's ids, one for each of `emails` (none in demo mode). */
  emailIds: z.array(z.string()).optional(),
  address: ContactAddressSchema.nullable(),
  language: ContactLanguage,
  tags: z.array(z.string()),
  preferences: z.object({
    doNotContact: z.boolean(),
    channels: z.array(Channel),
    topics: z.array(BroadcastTopic),
  }),
  investorProfile: InvestorProfileSchema.nullable(),
  assignedAgentId: z.string().nullable(),
  source: ContactSource,
  sourceDetail: z.string().nullable(),
  lastContactedAt: z.string().nullable(),
  aiNotes: z.array(AiNoteSchema),
  portalLink: z.object({ active: z.boolean(), lastVisitAt: z.string().nullable() }).nullable(),
  createdAt: z.string(),
});
export type Contact = z.infer<typeof ContactSchema>;

// The web platform's MLS statuses (seed/choices.json mls_standard_status); null: not listed.
export const PropertyStatus = z.enum([
  'active',
  'active_under_contract',
  'pending',
  'closed',
  'withdrawn',
  'expired',
  'canceled',
  'hold',
  'coming_soon',
]);

export const PropertyDataSchema = z.object({
  price: z.number().nullable().optional(),
  beds: z.number().nullable().optional(),
  baths: z.number().nullable().optional(),
  sqft: z.number().nullable().optional(),
  lotSize: z.string().nullable().optional(),
  yearBuilt: z.number().nullable().optional(),
  propertyType: PropertyType.nullable().optional(),
  taxes: z.number().nullable().optional(),
  description: z.string().nullable().optional(),
});
export type PropertyData = z.infer<typeof PropertyDataSchema>;

export const PropertySchema = z.object({
  id: z.string(),
  address: z.object({ street: z.string(), city: z.string(), state: z.string(), zip: z.string() }),
  mlsNumber: z.string().nullable(),
  mlsData: PropertyDataSchema,
  verifiedData: PropertyDataSchema,
  status: PropertyStatus.nullable(),
  photos: z.array(z.string()),
  ownerContactId: z.string().nullable(),
  tenantContactIds: z.array(z.string()),
  exclusivityEndsAt: z.string().nullable(),
  attentionScore: z.number(),
  createdAt: z.string(),
});
export type Property = z.infer<typeof PropertySchema>;

// The web platform's deal stages (seed/pipelines.json deal), in order.
export const DealStage = z.enum([
  'deal.interested',
  'deal.showing',
  'deal.offer',
  'deal.accepted',
  'deal.memorandum',
  'deal.contract_signing',
  'deal.under_contract',
  'deal.prepare_closing',
  'deal.closed',
  'deal.declined',
  'deal.fell_through',
]);
export type DealStage = z.infer<typeof DealStage>;
/** Won or lost: the deal is no longer open. */
export const ENDED_STAGES: readonly DealStage[] = ['deal.closed', 'deal.declined', 'deal.fell_through'];

export const DealSchema = z.object({
  id: z.string(),
  propertyId: z.string(),
  stage: DealStage,
  price: z.number(),
  commissionExpected: z.number(),
  commissionOverride: z.number().nullable(),
  ownerUserId: z.string(),
  partyContactIds: z.array(z.string()),
  updatedAt: z.string(),
});
export type Deal = z.infer<typeof DealSchema>;

// The web platform's task types (seed/task_types.json), same keys and order.
export const TaskType = z.enum([
  'call',
  'follow_up',
  'review',
  'approve',
  'one_off',
  'meeting',
]);
export type TaskType = z.infer<typeof TaskType>;
export const PriorityBand = z.enum(['high', 'normal', 'low']);
export type PriorityBand = z.infer<typeof PriorityBand>;
export const Urgency = z.enum(['critical', 'high', 'normal', 'low']);
export type Urgency = z.infer<typeof Urgency>;
export const TaskStatus = z.enum(['open', 'snoozed', 'done']);
export type TaskStatus = z.infer<typeof TaskStatus>;

export const TaskSchema = z.object({
  id: z.string(),
  // Set by the platform only (none in demo mode): the saved version, what this person may do with the task, its place in
  // the platform's order, whether it counts as overdue, and the names of who and what it is about.
  version: z.number().optional(),
  can: z.object({ complete: z.boolean(), snooze: z.boolean(), claim: z.boolean(), edit: z.boolean(), reopen: z.boolean() }).optional(),
  rank: z.number().optional(),
  overdue: z.boolean().optional(),
  assigneeName: z.string().nullable().optional(),
  relatedTitle: z.string().nullable().optional(),
  createdByName: z.string().nullable().optional(),
  title: z.string(),
  description: z.string().nullable(),
  type: TaskType,
  assigneeId: z.string().nullable(),
  assignedRole: UserRole.nullable(),
  relatedContactId: z.string().nullable(),
  relatedPropertyId: z.string().nullable(),
  relatedDealId: z.string().nullable(),
  relatedProjectId: z.string().nullable(),
  dueAt: z.string().nullable(),
  priorityScore: z.number(),
  priorityBand: PriorityBand,
  urgency: Urgency,
  status: TaskStatus,
  snoozedUntil: z.string().nullable(),
  attachments: z.array(z.object({ name: z.string(), type: z.string() })),
  signatureStatus: z.enum(['none', 'pending', 'signed']),
  summary: z.string().nullable(),
  origin: z.enum(['rule', 'user', 'ai']),
  originRuleId: z.string().nullable(),
  nextTaskTemplate: z.object({ title: z.string(), assignedRole: UserRole }).nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
});
export type Task = z.infer<typeof TaskSchema>;

// The web platform's call results (seed/choices.json call_result), same keys and order.
export const CallResult = z.enum([
  'no_answer',
  'busy',
  'voicemail',
  'not_in_service',
  'good_number',
  'do_not_call',
  'wrong_person',
]);
export type CallResult = z.infer<typeof CallResult>;

export const CommunicationSchema = z.object({
  id: z.string(),
  contactId: z.string(),
  userId: z.string().nullable(),
  channel: Channel,
  direction: z.enum(['in', 'out']),
  at: z.string(),
  durationSec: z.number().nullable(),
  missed: z.boolean(),
  returnedAt: z.string().nullable(),
  body: z.string().nullable(),
  subject: z.string().nullable(),
  summary: z.string().nullable(),
  transcript: z.string().nullable(),
  recordingAvailable: z.boolean(),
  status: z.enum(['pending', 'sent', 'failed', 'delivered']).nullable(),
  read: z.boolean(),
  outcome: CallResult.nullable(),
});
export type Communication = z.infer<typeof CommunicationSchema>;

export const NotificationType = z.enum([
  'new_task',
  'property_interest',
  'missed_call',
  'overdue',
  'ai_suggestion',
  'handoff',
]);
export type NotificationType = z.infer<typeof NotificationType>;

export const NotificationSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: NotificationType,
  title: z.string(),
  body: z.string().nullable(),
  link: z.string().nullable(),
  read: z.boolean(),
  createdAt: z.string(),
});
export type Notification = z.infer<typeof NotificationSchema>;

export const AutomationRuleSchema = z.object({ id: z.string(), name: z.string() });
export type AutomationRule = z.infer<typeof AutomationRuleSchema>;

export const SettingsSchema = z.object({
  priorityWeights: z.object({
    commissionBands: z.object({ highMin: z.number(), mediumMin: z.number() }),
  }),
  followUpTimeframes: z.object({
    uncontactedLeadDays: z.number(),
    inactivityMonths: z.number(),
    missedCallHours: z.number(),
    unchangedDealDays: z.number(),
    lowAttentionDays: z.number(),
    exclusivityWarningDays: z.number(),
  }),
  communication: z.object({ recording: z.boolean(), transcription: z.boolean() }),
  companyName: z.string(),
});
export type Settings = z.infer<typeof SettingsSchema>;

// ---- Assistant ----
export type AssistantRecord =
  | { kind: 'contact'; id: string; title: string; subtitle: string }
  | { kind: 'property'; id: string; title: string; subtitle: string }
  | { kind: 'task'; id: string; title: string; subtitle: string };

export type AssistantProposal = {
  id: string;
  title: string;
  description: string;
  applied: boolean;
};

export type AssistantResponse =
  | { type: 'text'; text: string }
  | { type: 'records'; text: string; records: AssistantRecord[] }
  | { type: 'proposal'; text: string; proposal: AssistantProposal };

export type AssistantMessage = {
  id: string;
  role: 'user' | 'assistant';
  at: string;
  text: string;
  response?: AssistantResponse;
};
