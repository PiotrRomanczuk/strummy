import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

/**
 * A Supabase client checked against the generated schema (`database.types.ts`).
 * A missing table or column, or a value outside an enum, fails
 * `npm run typecheck` instead of failing in Postgres at runtime (42703, 22P02).
 *
 * `createClient()` in `./server` and `./client` is still untyped: giving it the
 * generic surfaced 167 errors at once (#3014). Code moves over one area at a
 * time, through `createTypedClient()` (`./typed-server`, session) and
 * `createTypedBrowserClient()` (`./typed-browser`). Once nothing imports the
 * untyped factories, the generic moves into them and these two go.
 */
export type TypedSupabaseClient = SupabaseClient<Database>;
