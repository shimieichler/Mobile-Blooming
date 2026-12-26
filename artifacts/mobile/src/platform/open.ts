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
