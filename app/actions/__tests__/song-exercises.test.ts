/**
 * createSongExercise / deleteSongExercise: staff only, validated, duplicate names reported, errors never thrown.
 * The author (or an admin) removes an exercise; a demo account writes nothing.
 */

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

import { createSongExercise, deleteSongExercise } from '../song-exercises';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const SONG = '62a9c235-aed2-4912-a78b-0f079079ac92';
const EXERCISE = '8f1c2d3e-1111-4222-8333-444455556666';
const ME = 'profile-me';
const INPUT = {
  songId: SONG,
  videoId: 'bO28lB1uwp4',
  partN: 3,
  name: 'Riff',
  kind: 'riff',
  tempoPercent: 60,
  source: 'backing',
  note: '',
};

type Result = { data?: unknown; error: unknown; author?: string | null; missing?: boolean };

function client(result: Result) {
  const insert = jest.fn();
  // The delete reads back what it removed: no row means nothing was deleted.
  const removed = result.error ? null : (result.data ?? [{ id: EXERCISE }]);
  const del = jest.fn(() => ({
    eq: () => ({ select: () => Promise.resolve({ data: removed, error: result.error }) }),
  }));
  const chain = { select: () => chain, single: () => Promise.resolve(result) };
  insert.mockReturnValue(chain);
  const authorRow = result.missing ? null : { created_by: result.author ?? null };
  const lookupEq = jest.fn(() => ({
    maybeSingle: () => Promise.resolve({ data: authorRow, error: null }),
  }));
  const from = jest.fn(() => ({ insert, delete: del, select: () => ({ eq: lookupEq }) }));
  jest.mocked(createClient).mockResolvedValue({ from } as never);
  return { from, insert, del };
}

const as = (role: 'teacher' | 'student' | 'admin', extra: Record<string, unknown> = {}) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    isAdmin: role === 'admin',
    isTeacher: role === 'teacher',
    isDevelopment: false,
    profileId: ME,
    ...extra,
  } as never);

describe('createSongExercise', () => {
  it('stores the part with the recording, tempo, source and its author, and returns the new id', async () => {
    as('teacher');
    const db = client({ data: { id: EXERCISE }, error: null });
    expect(await createSongExercise(INPUT)).toEqual({ exerciseId: EXERCISE });
    expect(db.from).toHaveBeenCalledWith('song_exercises');
    expect(db.insert).toHaveBeenCalledWith({
      song_id: SONG,
      recording_url: 'https://www.youtube.com/watch?v=bO28lB1uwp4',
      part_n: 3,
      name: 'Riff',
      kind: 'riff',
      tempo_percent: 60,
      source: 'backing',
      note: null,
      created_by: ME,
    });
  });

  it('refuses a student, a demo account and invalid input without touching the database', async () => {
    const db = client({ data: null, error: null });
    as('student');
    expect(await createSongExercise(INPUT)).toEqual({ error: 'forbidden' });
    as('teacher', { isDevelopment: true });
    expect(await createSongExercise(INPUT)).toEqual({ error: 'forbidden' });
    as('teacher');
    expect(await createSongExercise({ ...INPUT, tempoPercent: 10 })).toEqual({ error: 'invalid' });
    expect(await createSongExercise('x')).toEqual({ error: 'invalid' });
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('reports a name already used on that part as duplicate, other failures as failed', async () => {
    as('teacher');
    client({ data: null, error: { code: '23505', message: 'duplicate key' } });
    expect(await createSongExercise(INPUT)).toEqual({ error: 'duplicate' });
    client({ data: null, error: { code: '42501', message: 'denied' } });
    expect(await createSongExercise(INPUT)).toEqual({ error: 'failed' });
  });
});

describe('deleteSongExercise', () => {
  it('deletes the exercise of the caller', async () => {
    as('teacher');
    const db = client({ error: null, author: ME });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ deleted: true });
    expect(db.del).toHaveBeenCalled();
  });

  it('lets an admin delete any exercise, also one with no author', async () => {
    as('admin');
    expect(await deleteSongExercise(EXERCISE)).toEqual({ deleted: true });
    client({ error: null, author: 'someone-else' });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ deleted: true });
    client({ error: null, author: null });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ deleted: true });
  });

  it('refuses a teacher for another teacher’s exercise and for one with no author', async () => {
    as('teacher');
    const db = client({ error: null, author: 'someone-else' });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'forbidden' });
    client({ error: null, author: null });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'forbidden' });
    expect(db.del).not.toHaveBeenCalled();
  });

  it('refuses a student, a demo account and a bad id, and reports a missing row or a failure', async () => {
    const db = client({ error: null, author: ME });
    as('student');
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'forbidden' });
    as('teacher', { isDevelopment: true });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'forbidden' });
    as('teacher');
    expect(await deleteSongExercise('nope')).toEqual({ error: 'invalid' });
    expect(db.del).not.toHaveBeenCalled();
    client({ error: null, missing: true });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'failed' });
    client({ error: { message: 'boom' }, author: ME });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'failed' });
    client({ data: [], error: null, author: ME });
    expect(await deleteSongExercise(EXERCISE)).toEqual({ error: 'failed' });
  });
});
