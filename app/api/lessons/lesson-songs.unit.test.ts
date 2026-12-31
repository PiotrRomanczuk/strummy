/**
 * A lesson's songs: a failed write is reported to the caller, and an edit never
 * removes songs when the new ones could not be added.
 */
import { handleLessonSongsUpdate, LESSON_SONGS_NOT_SAVED } from './lesson-songs';

jest.mock('@/lib/logger', () => {
  const log = { error: jest.fn(), warn: jest.fn(), info: jest.fn() };
  return { logger: log, createLogger: () => log };
});

type Step = 'select' | 'insert' | 'delete';

/** A `lesson_songs` client that fails the given steps and records the writes. */
function client(failing: Step[] = [], current = ['old']) {
  const writes: Step[] = [];
  const answer = (step: Step, data: unknown = null) => ({
    data: failing.includes(step) ? null : data,
    error: failing.includes(step) ? { code: '23503' } : null,
  });
  const rows = current.map((song_id) => ({ song_id }));
  const from = () => ({
    select: () => ({ eq: async () => answer('select', rows) }),
    insert: async () => {
      writes.push('insert');
      return answer('insert');
    },
    delete: () => ({
      eq: () => ({
        in: async () => {
          writes.push('delete');
          return answer('delete');
        },
      }),
    }),
  });
  return { supabase: { from } as never, writes };
}

describe('handleLessonSongsUpdate', () => {
  it('adds the new songs before removing the old ones', async () => {
    const { supabase, writes } = client();
    await expect(handleLessonSongsUpdate(supabase, 'l1', ['new'])).resolves.toEqual({});
    expect(writes).toEqual(['insert', 'delete']);
  });

  it('removes nothing when the new songs cannot be added', async () => {
    const { supabase, writes } = client(['insert']);
    await expect(handleLessonSongsUpdate(supabase, 'l1', ['new'])).resolves.toEqual({
      error: LESSON_SONGS_NOT_SAVED,
    });
    expect(writes).toEqual(['insert']);
  });

  it.each<[Step, Step[]]>([
    ['delete', ['insert', 'delete']],
    ['select', []],
  ])('reports a failed %s', async (step, expected) => {
    const { supabase, writes } = client([step]);
    await expect(handleLessonSongsUpdate(supabase, 'l1', ['new'])).resolves.toEqual({
      error: LESSON_SONGS_NOT_SAVED,
    });
    expect(writes).toEqual(expected);
  });
});
