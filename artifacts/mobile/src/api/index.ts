import { REAL_SIGN_IN } from '@/src/store/authConfig';
import type { Api } from './endpoints';
import { liveApi } from './live';
import { mockApi } from './mock/api';

/** Demo data on this phone, until the app is set up with the web platform's sign-in. */
export const USE_MOCK = !REAL_SIGN_IN;

export const api: Api = USE_MOCK ? mockApi : liveApi;
export type { Api } from './endpoints';
