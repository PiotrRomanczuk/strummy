/**
 * A lesson's songs: a failed write is reported to the caller, and an edit never
 * removes songs when the new ones could not be added.
 */
import { addSongsToLesson, handleLessonSongsUpdate, LESSON_SONGS_NOT_SAVED } from './lesson-songs';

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

describe('addSongsToLesson', () => {
  const refused = { data: null, error: { code: '42501' } };
  /** `failing` tables refuse every request; `inserted` records the lesson's songs. */
  function newLesson(failing: string[]) {
    const inserted: unknown[] = [];
    const from = (table: string) => {
      const answer = (data: unknown) => (failing.includes(table) ? refused : { data, error: null });
      return {
        select: () => ({
          eq: () => ({
            single: async () => answer({ student_id: 's1', teacher_id: 't1' }),
            in: async () => answer([{ id: 'r1', song_id: 'a' }]),
          }),
        }),
        upsert: async () => answer(null),
        insert: async (rows: unknown[]) => {
          inserted.push(...rows);
          return answer(null);
        },
      };
    };
    return { supabase: { from } as never, inserted };
  }

  it.each([
    ['everything works', [], 'r1'],
    ['the repertoire cannot be written or read', ['student_repertoire'], null],
    ['the lesson cannot be read', ['lessons'], null],
  ])('says nothing is missing when the songs are on the lesson: %s', async (_when, failing, id) => {
    const { supabase, inserted } = newLesson(failing);
    await expect(addSongsToLesson(supabase, 'l1', ['a'])).resolves.toEqual({});
    expect(inserted).toEqual([{ lesson_id: 'l1', song_id: 'a', repertoire_id: id }]);
  });

  it('reports songs that are not on the lesson', async () => {
    const { supabase } = newLesson(['lesson_songs']);
    await expect(addSongsToLesson(supabase, 'l1', ['a'])).resolves.toEqual({
      error: LESSON_SONGS_NOT_SAVED,
    });
  });
});
