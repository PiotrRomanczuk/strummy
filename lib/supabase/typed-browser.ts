import { createClient } from './client';
import type { TypedSupabaseClient } from './typed-client';

/**
 * The browser client of `./client`, typed against the schema (see
 * `./typed-client`). Delegates to `createClient()`, like `./typed-server`.
 */
export function createTypedBrowserClient(): TypedSupabaseClient {
  return createClient();
}
