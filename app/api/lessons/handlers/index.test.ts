/**
 * The guards at the top of the four lesson handlers, before any read or write.
 * The routes never get that far without an account (withApiAuth answers first),
 * so these are the handlers' own second line; who may do what to whose lesson is
 * proved in ../route.rls.test.ts and ../[id]/route.rls.test.ts.
 */
import {
  createLessonHandler,
  deleteLessonHandler,
  getLessonsHandler,
  updateLessonHandler,
} from '.';
import type { SupabaseClient, UserProfile } from './types';

const ID = '00000000-0000-4000-a000-000000000001';
const teacher: UserProfile = { isAdmin: false, isTeacher: true, isStudent: false };
/** No methods: a handler that reached for the database would throw. */
const noDatabase = {} as unknown as SupabaseClient;

type Caller = { id: string } | null;
const handlers: [string, (caller: Caller, profile: UserProfile | null) => Promise<object>][] = [
  ['list', (caller, profile) => getLessonsHandler(noDatabase, caller, profile, {})],
  ['create', (caller, profile) => createLessonHandler(noDatabase, caller?.id ?? null, profile, {})],
  ['update', (caller, profile) => updateLessonHandler(noDatabase, caller, profile, ID, {})],
  ['delete', (caller, profile) => deleteLessonHandler(noDatabase, caller, profile, ID)],
];

describe.each(handlers)('lesson handler: %s', (_name, run) => {
  it('answers 401 without a signed-in user', async () => {
    await expect(run(null, teacher)).resolves.toEqual({ status: 401, error: 'Unauthorized' });
  });

  it('answers 404 for an account without a profile', async () => {
    await expect(run({ id: ID }, null)).resolves.toEqual({
      status: 404,
      error: 'Profile not found',
    });
  });
});
