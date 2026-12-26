/**
 * Real REST client (Phase 2). Implements the same Api interface against
 * EXPO_PUBLIC_API_URL with a bearer token. Not exercised in Phase 1.
 */
import type { Api } from './endpoints';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? '';
let token: string | null = null;

export function setToken(t: string | null) {
  token = t;
}

export class HttpError extends Error {
  code: string;
  status: number;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let code = 'http_error';
    let message = res.statusText;
    try {
      const j = (await res.json()) as { error?: { code?: string; message?: string } };
      code = j.error?.code ?? code;
      message = j.error?.message ?? message;
    } catch {
      // keep defaults
    }
    throw new HttpError(res.status, code, message);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

const q = (params: Record<string, string | undefined>) => {
  const s = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`)
    .join('&');
  return s ? `?${s}` : '';
};

export const restApi: Api = {
  login: (input) => request('POST', '/api/auth/login', input),
  me: () => request('GET', '/api/me'),
  logout: async () => {
    token = null;
  },
  listTasks: (p) => request('GET', `/api/tasks${q({ scope: 'mine', status: p?.status })}`),
  getTask: (id) => request('GET', `/api/tasks/${id}`),
  patchTask: (id, patch) => request('PATCH', `/api/tasks/${id}`, patch),
  createTask: (input) => request('POST', '/api/tasks', input),
  updateTask: (id, edit) => request('PATCH', `/api/tasks/${id}`, edit),
  claimTask: (id) => request('POST', `/api/tasks/${id}/claim`),
  listContacts: (p) => request('GET', `/api/contacts${q({ scope: 'mine', q: p?.q, role: p?.role })}`),
  getContact: (id) => request('GET', `/api/contacts/${id}`),
  updateContact: (id, edit) => request('PATCH', `/api/contacts/${id}`, edit),
  listCommunications: (id) => request('GET', `/api/contacts/${id}/communications`),
  sendSms: (input) => request('POST', '/api/communications/sms', input),
  retrySms: (id) => request('POST', `/api/communications/sms/${id}/retry`),
  logCall: (input) => request('POST', '/api/communications/calls/log', input),
  markThreadRead: (contactId) => request('POST', `/api/contacts/${contactId}/sms/read`),
  getInbox: () => request('GET', '/api/inbox'),
  listNotifications: () => request('GET', '/api/notifications'),
  patchNotification: (id, patch) => request('PATCH', `/api/notifications/${id}`, patch),
  readAllNotifications: () => request('POST', '/api/notifications/read-all'),
  getProperty: (id) => request('GET', `/api/properties/${id}`),
  assistantQuery: (input) => request('POST', '/api/assistant/query', input),
  assistantApply: (input) => request('POST', '/api/assistant/apply', input),
  getAssistantHistory: () => request('GET', '/api/assistant/history'),
  saveAssistantHistory: (messages) => request('PUT', '/api/assistant/history', { messages }),
  directory: () => request('GET', '/api/directory'),
  resetDemo: async () => {
    throw new HttpError(400, 'not_supported', 'Reset is only available in demo mode');
  },
};
