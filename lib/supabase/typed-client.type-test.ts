/**
 * Type test for the typed Supabase factories (#3014). Compiled by
 * `npm run typecheck`, never run and never imported.
 *
 * Every `@ts-expect-error` below has to stay an error. If a factory loses the
 * `<Database>` generic, or `TypedSupabaseClient` widens to `any`, the
 * directives turn unused and typecheck fails with TS2578. Each case is a bug
 * the untyped client let through to Postgres (see the #3014 measurement).
 */
import type { TypedSupabaseClient } from './typed-client';
import type { createTypedBrowserClient } from './typed-browser';
import type { createTypedClient } from './typed-server';

type SessionClient = Awaited<ReturnType<typeof createTypedClient>>;
type BrowserClient = ReturnType<typeof createTypedBrowserClient>;

export async function typedClientsRejectUnknownSchema(
  session: SessionClient,
  browser: BrowserClient
): Promise<void> {
  void (session satisfies TypedSupabaseClient);
  void (browser satisfies TypedSupabaseClient);

  // @ts-expect-error -- there is no `lesson_templates` table
  void session.from('lesson_templates');
  // @ts-expect-error -- there is no `user_favorites` table
  void browser.from('user_favorites');

  // @ts-expect-error -- `lesson_songs` has no `student_id` column
  void session.from('lesson_songs').select('id').eq('student_id', 'x');
  // @ts-expect-error -- 'pending' is not an `assignment_status`
  void browser.from('assignments').select('id').eq('status', 'pending');
  // @ts-expect-error -- `lessons` has no `date` column (it is `scheduled_at`)
  void session.from('lessons').update({ date: '2026-12-07' });

  const { data: broken } = await session.from('lessons').select('id, date').single();
  // @ts-expect-error -- selecting a missing column yields a SelectQueryError, not a row
  void broken?.id;

  const { data: lesson } = await browser.from('lessons').select('scheduled_at').single();
  void (lesson?.scheduled_at satisfies string | undefined);
}
