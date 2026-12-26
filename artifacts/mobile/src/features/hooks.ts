/**
 * TanStack Query hooks over the API contract. Mutations are optimistic where
 * the guide requires it (complete/snooze, SMS, notifications).
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/src/api';
import type { CallLogInput, ContactDetail, ContactPageParams, CreateTaskInput, InboxResult, TaskEdit } from '@/src/api/endpoints';
import type { Communication, Contact, Notification, Task } from '@/src/types';
import type { ContactEdit } from '@/src/utils/contactEdit';

export const keys = {
  tasks: ['tasks'] as const,
  task: (id: string) => ['task', id] as const,
  contacts: (q: string, role: string) => ['contacts', q, role] as const,
  contact: (id: string) => ['contact', id] as const,
  comms: (contactId: string) => ['comms', contactId] as const,
  inbox: ['inbox'] as const,
  notifications: ['notifications'] as const,
  property: (id: string) => ['property', id] as const,
  directory: ['directory'] as const,
  assistantHistory: ['assistantHistory'] as const,
};

export function useTasks() {
  return useQuery({ queryKey: keys.tasks, queryFn: () => api.listTasks({ status: 'all' }) });
}
export function useTask(id: string) {
  return useQuery({ queryKey: keys.task(id), queryFn: () => api.getTask(id), enabled: !!id });
}
export function useContacts(q: string, role: string) {
  return useQuery({
    queryKey: keys.contacts(q, role),
    queryFn: () => api.listContacts({ q, role }),
    placeholderData: (prev) => prev,
  });
}
/** A contact list a page at a time: searched, filtered and ordered where the contacts are kept. */
export function useContactPages(params: Omit<ContactPageParams, 'cursor'>) {
  return useInfiniteQuery({
    queryKey: ['contacts', 'pages', params],
    queryFn: ({ pageParam }) => api.pageContacts({ ...params, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: (prev) => prev,
  });
}
export function useContact(id: string) {
  return useQuery({ queryKey: keys.contact(id), queryFn: () => api.getContact(id), enabled: !!id });
}
export function useCommunications(contactId: string) {
  return useQuery({
    queryKey: keys.comms(contactId),
    queryFn: () => api.listCommunications(contactId),
    enabled: !!contactId,
  });
}
export function useInbox() {
  return useQuery({ queryKey: keys.inbox, queryFn: () => api.getInbox(), refetchInterval: 30000 });
}
export function useNotifications() {
  return useQuery({ queryKey: keys.notifications, queryFn: () => api.listNotifications(), refetchInterval: 30000 });
}
export function useProperty(id: string) {
  return useQuery({ queryKey: keys.property(id), queryFn: () => api.getProperty(id), enabled: !!id });
}
export function useDirectory() {
  return useQuery({ queryKey: keys.directory, queryFn: () => api.directory(), staleTime: 60000 });
}

function patchTaskInCaches(qc: ReturnType<typeof useQueryClient>, id: string, patch: Partial<Task>) {
  qc.setQueryData<Task[]>(keys.tasks, (old) => old?.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  qc.setQueriesData<{ task: Task }>({ queryKey: ['task', id] }, (old) =>
    old ? { ...old, task: { ...old.task, ...patch } } : old,
  );
  qc.setQueriesData<{ tasks: Task[] }>({ queryKey: ['contact'] }, (old) =>
    old && 'tasks' in old ? { ...old, tasks: old.tasks.map((t) => (t.id === id ? { ...t, ...patch } : t)) } : old,
  );
}

export function useTaskMutations() {
  const qc = useQueryClient();
  const invalidateAfter = () => {
    void qc.invalidateQueries({ queryKey: keys.tasks });
    void qc.invalidateQueries({ queryKey: ['task'] });
    void qc.invalidateQueries({ queryKey: keys.notifications });
    void qc.invalidateQueries({ queryKey: ['contact'] });
    void qc.invalidateQueries({ queryKey: ['property'] });
  };

  const complete = useMutation({
    mutationFn: ({ task, withChildren }: { task: Task; withChildren?: boolean }) => api.patchTask(task.id, { status: 'done', version: task.version, withChildren }),
    onMutate: async ({ task: { id } }) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const prev = qc.getQueryData<Task[]>(keys.tasks);
      patchTaskInCaches(qc, id, { status: 'done', completedAt: new Date().toISOString(), snoozedUntil: null });
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.tasks, ctx.prev);
    },
    onSuccess: (res) => {
      patchTaskInCaches(qc, res.task.id, res.task);
      if (res.nextTask) {
        qc.setQueryData<Task[]>(keys.tasks, (old) => (old ? [res.nextTask!, ...old] : old));
      }
    },
    onSettled: invalidateAfter,
  });

  const snooze = useMutation({
    mutationFn: ({ task, until }: { task: Task; until: string }) => api.patchTask(task.id, { status: 'snoozed', snoozedUntil: until, version: task.version }),
    onMutate: async ({ task: { id }, until }) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const prev = qc.getQueryData<Task[]>(keys.tasks);
      patchTaskInCaches(qc, id, { status: 'snoozed', snoozedUntil: until });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.tasks, ctx.prev);
    },
    onSettled: invalidateAfter,
  });

  const reopen = useMutation({
    mutationFn: (id: string) => api.patchTask(id, { status: 'open' }),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: keys.tasks });
      const prev = qc.getQueryData<Task[]>(keys.tasks);
      patchTaskInCaches(qc, id, { status: 'open', completedAt: null, snoozedUntil: null });
      return { prev };
    },
    onError: (_e, _id, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.tasks, ctx.prev);
    },
    onSettled: invalidateAfter,
  });

  const claim = useMutation({
    mutationFn: (id: string) => api.claimTask(id),
    onSuccess: (task) => patchTaskInCaches(qc, task.id, task),
    onSettled: invalidateAfter,
  });

  const update = useMutation({
    mutationFn: ({ base, edit }: { base: Task; edit: TaskEdit }) => api.updateTask(base.id, edit, base),
    onSuccess: (task) => patchTaskInCaches(qc, task.id, task),
    onSettled: invalidateAfter,
  });

  const create = useMutation({
    mutationFn: (input: CreateTaskInput) => api.createTask(input),
    onSuccess: (task) => {
      qc.setQueryData<Task[]>(keys.tasks, (old) => (old ? [task, ...old] : old));
    },
    onSettled: invalidateAfter,
  });

  return { complete, snooze, reopen, claim, update, create };
}

export function useSmsMutations(contactId: string) {
  const qc = useQueryClient();
  const key = keys.comms(contactId);

  const send = useMutation({
    mutationFn: ({ body }: { body: string; localId: string }) => api.sendSms({ contactId, body }),
    onMutate: async ({ body, localId }) => {
      await qc.cancelQueries({ queryKey: key });
      const optimistic: Communication = {
        id: localId,
        contactId,
        userId: null,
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
        status: 'pending',
        read: true,
        outcome: null,
      };
      qc.setQueryData<Communication[]>(key, (old) => [optimistic, ...(old ?? [])]);
      return { localId };
    },
    onSuccess: (saved, { localId }) => {
      qc.setQueryData<Communication[]>(key, (old) => old?.map((c) => (c.id === localId ? saved : c)));
    },
    onError: (_e, { localId }) => {
      qc.setQueryData<Communication[]>(key, (old) =>
        old?.map((c) => (c.id === localId ? { ...c, status: 'failed' as const } : c)),
      );
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: keys.inbox });
      void qc.invalidateQueries({ queryKey: keys.contact(contactId) });
    },
  });

  const retry = useMutation({
    mutationFn: (c: Communication) =>
      c.id.startsWith('local_') ? api.sendSms({ contactId, body: c.body ?? '' }) : api.retrySms(c.id),
    onMutate: async (c) => {
      qc.setQueryData<Communication[]>(key, (old) =>
        old?.map((x) => (x.id === c.id ? { ...x, status: 'pending' as const } : x)),
      );
    },
    onSuccess: (saved, c) => {
      qc.setQueryData<Communication[]>(key, (old) => old?.map((x) => (x.id === c.id ? saved : x)));
    },
    onError: (_e, c) => {
      qc.setQueryData<Communication[]>(key, (old) =>
        old?.map((x) => (x.id === c.id ? { ...x, status: 'failed' as const } : x)),
      );
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.inbox }),
  });

  const markRead = useMutation({
    mutationFn: () => api.markThreadRead(contactId),
    onMutate: () => {
      qc.setQueryData<Communication[]>(key, (old) => old?.map((c) => ({ ...c, read: true })));
      qc.setQueryData<InboxResult>(keys.inbox, (old) =>
        old
          ? { ...old, threads: old.threads.map((t) => (t.contactId === contactId ? { ...t, unreadCount: 0 } : t)) }
          : old,
      );
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.inbox }),
  });

  return { send, retry, markRead };
}

export function useUpdateContact(base: Contact) {
  const { id } = base;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (edit: ContactEdit) => api.updateContact(id, edit, base),
    onSuccess: (contact) => {
      qc.setQueryData<ContactDetail>(keys.contact(id), (old) => (old ? { ...old, contact } : old));
      // Every screen that shows the contact's name or details.
      for (const queryKey of [keys.contact(id), ['contacts'], ['task'], keys.tasks, ['property'], keys.directory]) void qc.invalidateQueries({ queryKey });
    },
  });
}

export function useLogCall() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CallLogInput) => api.logCall(input),
    onSuccess: (res, input) => {
      qc.setQueryData<Communication[]>(keys.comms(input.contactId), (old) =>
        old ? [res.communication, ...old] : old,
      );
      if (res.followUpTask) {
        qc.setQueryData<Task[]>(keys.tasks, (old) => (old ? [res.followUpTask!, ...old] : old));
      }
    },
    onSettled: (_r, _e, input) => {
      void qc.invalidateQueries({ queryKey: keys.inbox });
      void qc.invalidateQueries({ queryKey: keys.comms(input.contactId) });
      void qc.invalidateQueries({ queryKey: keys.contact(input.contactId) });
      void qc.invalidateQueries({ queryKey: keys.tasks });
      void qc.invalidateQueries({ queryKey: ['task'] });
      void qc.invalidateQueries({ queryKey: ['contacts'] });
    },
  });
}

export function useNotificationMutations() {
  const qc = useQueryClient();
  const setRead = useMutation({
    mutationFn: ({ id, read }: { id: string; read: boolean }) => api.patchNotification(id, { read }),
    onMutate: async ({ id, read }) => {
      await qc.cancelQueries({ queryKey: keys.notifications });
      const prev = qc.getQueryData<Notification[]>(keys.notifications);
      qc.setQueryData<Notification[]>(keys.notifications, (old) => old?.map((n) => (n.id === id ? { ...n, read } : n)));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.notifications, ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.notifications }),
  });
  const readAll = useMutation({
    mutationFn: () => api.readAllNotifications(),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: keys.notifications });
      const prev = qc.getQueryData<Notification[]>(keys.notifications);
      qc.setQueryData<Notification[]>(keys.notifications, (old) => old?.map((n) => ({ ...n, read: true })));
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(keys.notifications, ctx.prev);
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: keys.notifications }),
  });
  return { setRead, readAll };
}

export function useUnreadCounts() {
  const inbox = useInbox();
  const notifications = useNotifications();
  const missed = inbox.data?.calls.filter((c) => c.missed && !c.returnedAt).length ?? 0;
  const unreadSms = inbox.data?.threads.reduce((a, t) => a + t.unreadCount, 0) ?? 0;
  const alerts = notifications.data?.filter((n) => !n.read).length ?? 0;
  return { inbox: missed + unreadSms, alerts };
}
