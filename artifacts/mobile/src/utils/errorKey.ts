/** The words for a refused change, by the platform's error code. */
const KEYS: Record<string, string> = {
  version_conflict: 'm.error.changed',
  forbidden: 'm.error.forbidden',
  needs_approval: 'm.error.needsApproval',
  do_not_contact: 'm.contact.dncHint',
  already_claimed: 'm.task.alreadyClaimed',
};

export function errorKey(error: unknown, otherwise = 'common.error'): string {
  return KEYS[(error as { code?: string } | null)?.code ?? ''] ?? otherwise;
}
