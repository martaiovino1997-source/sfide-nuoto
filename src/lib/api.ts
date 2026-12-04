import { realApi } from './realApi';
import { fakeApi } from './fakeApi';
import type { Api } from './types';

/** The app's single data access point. Tests mock this module; VITE_FAKE_API=1 uses in-memory data. */
export const api: Api = import.meta.env.VITE_FAKE_API === '1' ? fakeApi : realApi;
export type * from './types';
