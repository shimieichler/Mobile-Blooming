import { restApi } from './client';
import type { Api } from './endpoints';
import { mockApi } from './mock/api';

export const USE_MOCK = (process.env.EXPO_PUBLIC_USE_MOCK ?? 'true') !== 'false';

export const api: Api = USE_MOCK ? mockApi : restApi;
export type { Api } from './endpoints';
