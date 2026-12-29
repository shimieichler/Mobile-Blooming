/** The web platform's own sign-in: /api/public/auth, the same door the web uses. The app keeps the session's token. */
import { z } from 'zod';
import { PLATFORM_URL } from '@/src/store/authConfig';

const TIMEOUT_MS = 20_000;
const SignedIn = z.object({ token: z.string() });

/** Why the platform refused; `code` is its own word, or `network` when it did not answer. */
export class SignInError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

async function post(path: string, body?: unknown, token?: string): Promise<unknown> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${PLATFORM_URL}/api/public/auth/${path}`, {
      method: 'POST',
      credentials: 'omit',
      headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    }).catch(() => {
      throw new SignInError('network');
    });
    const data = (await res.json().catch(() => null)) as { code?: string } | null;
    if (!res.ok) throw new SignInError(data?.code ?? 'error');
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/** The session's token, to keep in secure storage. */
export async function passwordSignIn(email: string, password: string): Promise<string> {
  return SignedIn.parse(await post('password', { email, password, client: 'mobile' })).token;
}
/** E-mails a choose-your-password link; it opens the web page. The answer never says whether the e-mail is on the team. */
export const sendPasswordLink = (email: string) => post('link', { email });
/** A one-time code that signs in the map screen, which is the web's own page. */
export const mapCode = async (token: string): Promise<string> => z.object({ code: z.string() }).parse(await post('phone-map', undefined, token)).code;
export const endSession = (token: string) => post('sign-out', undefined, token);
