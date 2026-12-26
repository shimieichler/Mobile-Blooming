/**
 * TanStack Query hooks over the API contract. Mutations are optimistic where
 * the guide requires it (complete/snooze).
 */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '@/src/api';
import type { CallLogInput, ContactDetail, ContactPageParams, CreateTaskInput, TaskEdit } from '@/src/api/endpoints';
import type { Communication, Contact, Task } from '@/src/types';
import type { ContactEdit } from '@/src/utils/contactEdit';

export const keys = {
  tasks: ['tasks'] as const,
  task: (id: string) => ['task', id] as const,
  contact: (id: string) => ['contact', id] as const,
  comms: (contactId: string) => ['comms', contactId] as const,
  directory: ['directory'] as const,
};

/** The platform's own lists and record pages, which show the same records. */
const refreshPages = (qc: QueryClient) => {
  for (const queryKey of [['page'], ['rows']]) void qc.invalidateQueries({ queryKey });
};

/** Every screen that may show a task that was just changed. */
export const refreshAfterTask = (qc: QueryClient) => {
  refreshPages(qc);
  for (const queryKey of [keys.tasks, ['task'], ['contact']]) void qc.invalidateQueries({ queryKey });
};

export function useTasks() {
  return useQuery({ queryKey: keys.tasks, queryFn: () => api.listTasks({ status: 'all' }) });
}
export function useTask(id: string) {
  return useQuery({ queryKey: keys.task(id), queryFn: () => api.getTask(id), enabled: !!id });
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
  const invalidateAfter = () => refreshAfterTask(qc);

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

export function useUpdateContact(base: Contact) {
  const { id } = base;
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (edit: ContactEdit) => api.updateContact(id, edit, base),
    onSuccess: (contact) => {
      refreshPages(qc);
      qc.setQueryData<ContactDetail>(keys.contact(id), (old) => (old ? { ...old, contact } : old));
      // Every screen that shows the contact's name or details.
      for (const queryKey of [keys.contact(id), ['contacts'], ['task'], keys.tasks, keys.directory]) void qc.invalidateQueries({ queryKey });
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
      refreshPages(qc);
      void qc.invalidateQueries({ queryKey: keys.comms(input.contactId) });
      void qc.invalidateQueries({ queryKey: keys.contact(input.contactId) });
      void qc.invalidateQueries({ queryKey: keys.tasks });
      void qc.invalidateQueries({ queryKey: ['task'] });
      void qc.invalidateQueries({ queryKey: ['contacts'] });
    },
  });
}
