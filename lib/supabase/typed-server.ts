import { createClient } from './server';
import type { TypedSupabaseClient } from './typed-client';

/**
 * The session (cookie) client of `./server`, typed against the schema.
 *
 * The same client at runtime: it delegates to `createClient()`, so a test that
 * mocks `@/lib/supabase/server` covers code that calls this one as well.
 */
export async function createTypedClient(): Promise<TypedSupabaseClient> {
  return createClient();
}
