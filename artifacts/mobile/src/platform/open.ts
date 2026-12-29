import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import type { RowCtx } from './api';
import { useShell } from './hooks';

/** The kinds with a screen of their own here; every other kind opens the general record screen. */
const OWN: Record<string, string> = { contact: '/contact/', task: '/task/' };

/** Opens a record, or null for a kind the platform does not open. */
export function useOpenRow(): (row: RowCtx) => (() => void) | null {
  const router = useRouter();
  const kinds = useShell().data?.catalogue.kinds;
  return useCallback(
    ({ type, id }) => (kinds?.[type]?.opens === false ? null : () => router.push((OWN[type] ? OWN[type] + id : '/row/' + type + '/' + id) as never)),
    [kinds, router],
  );
}

/** Where a menu page opens in this app when it has a screen of its own; any other page opens the general list screen. */
export const PAGES: Record<string, string> = { '/today': '/work', '/tasks': '/tasks', '/contacts': '/contacts', '/dashboard': '/dashboard', '/calendar': '/calendar', '/team': '/team', '/map': '/map', '/inbox': '/inbox' };
/** A platform address as a screen here: "/tasks/list/<id>" is that list of the tasks page. */
function screenOf(path: string): string {
  const [page, id] = path.split(/[?#]/)[0]!.replace(/\/+$/, '').split('/list/');
  if (id) return `/list${page}?list=${id}`;
  if (!page) return '/';
  if (page === '/preferences') return '/settings';
  if (page === '/settings') return '/system';
  return PAGES[page] ?? '/list' + page;
}
/** Takes the person where the Assistant was asked to go. */
export function useGoTo(): (to: { path?: string; row?: RowCtx }) => void {
  const router = useRouter();
  const openRow = useOpenRow();
  return useCallback(({ path, row }) => (path ? router.navigate(screenOf(path) as never) : row ? openRow(row)?.() : undefined), [router, openRow]);
}
