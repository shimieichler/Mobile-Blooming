/** Who the signed-in person is on the web platform: GET /api/app/me, the same call the web makes. */
import { z } from 'zod';
import { PLATFORM_URL } from '@/src/store/authConfig';
import type { AccessProblem } from '@/src/store/auth';
import { UserRole, type User } from '@/src/types';

const Me = z.object({
  member: z.object({ id: z.string(), userId: z.string(), userVersion: z.number(), name: z.string().nullable(), email: z.string(), role: z.string(), locale: z.string().nullable() }),
  org: z.object({ defaultLocale: z.string() }),
});
const TIMEOUT_MS = 20_000;

export type Member = Pick<User, 'id' | 'name' | 'email' | 'role' | 'language'> & { userId: string; userVersion: number };

/** The member, or why the platform did not let them in; `signedOut` when the session has ended. */
export async function fetchMember(getToken: () => Promise<string | null>): Promise<Member | AccessProblem | 'signedOut'> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const token = await getToken();
    if (!token) return 'signedOut';
    const res = await fetch(`${PLATFORM_URL}/api/app/me`, { headers: { Authorization: `Bearer ${token}` }, signal: abort.signal });
    if (res.status === 401) return 'signedOut';
    const body: unknown = await res.json();
    if (res.status === 403) {
      const code = (body as { code?: string }).code;
      return code === 'not_invited' ? 'notInvited' : code === 'org_required' ? 'orgRequired' : 'error';
    }
    if (!res.ok) return 'error';
    const { member, org } = Me.parse(body);
    const role = UserRole.safeParse(member.role);
    return { id: member.id, name: member.name ?? member.email, email: member.email, role: role.success ? role.data : 'agent', language: (member.locale ?? org.defaultLocale) === 'yi' ? 'yi' : 'en', userId: member.userId, userVersion: member.userVersion };
  } catch {
    return 'error';
  } finally {
    clearTimeout(timer);
  }
}
