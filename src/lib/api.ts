import { realApi } from './realApi';
import type { Api } from './types';

/** The app's single data access point. Tests mock this module. */
export const api: Api = realApi;
export type * from './types';
