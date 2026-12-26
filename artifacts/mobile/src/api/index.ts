import type { Api } from './endpoints';
import { liveApi } from './live';

export const api: Api = liveApi;
export type { Api } from './endpoints';
