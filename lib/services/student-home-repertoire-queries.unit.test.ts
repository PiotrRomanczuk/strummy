/** The lower half of a student's home: their songs, and what happened lately, newest first. */

import {
  getStudentHomeActivity,
  getStudentHomeRepertoire,
} from './student-home-repertoire-queries';

const mockWarn = jest.fn();
jest.mock('@/lib/logger', () => ({ logger: { warn: (...args: unknown[]) => mockWarn(...args) } }));

type Answer = { data: unknown; error: { message: string } | null };
let mockAnswers: Record<string, Answer>;
const mockCalls = jest.fn();

/** A query that records each step with its table and answers with that table's rows. */
const mockQuery = (table: string) => {
  const query: Record<string, unknown> = {
    then: (resolve: (answer: Answer) => void) =>
      resolve(mockAnswers[table] ?? { data: [], error: null }),
  };
  for (const step of ['select', 'eq', 'is', 'order', 'limit']) {
    query[step] = (...args: unknown[]) => {
      mockCalls(table, step, ...args);
      return query;
    };
  }
  return query;
};
jest.mock('@/lib/supabase/server', () => ({
  createClient: () => Promise.resolve({ from: (table: string) => mockQuery(table) }),
}));

const ok = (data: unknown): Answer => ({ data, error: null });

beforeEach(() => {
  jest.clearAllMocks();
  mockAnswers = {};
});

describe('getStudentHomeRepertoire', () => {
  const row = (change: Record<string, unknown>) => ({
    song_id: 's1',
    current_status: 'started',
    total_practice_minutes: 30,
    last_practiced_at: '2026-07-01T10:00:00Z',
    capo_fret: null,
    preferred_key: null,
    songs: { title: 'Wonderwall', author: 'Oasis', key: 'Em', capo_fret: 2 },
    ...change,
  });

  it("reads one student's songs, with the song's own key and capo", async () => {
    mockAnswers.student_repertoire = ok([row({})]);

    expect(await getStudentHomeRepertoire('p1')).toEqual([
      {
        songId: 's1',
        title: 'Wonderwall',
        author: 'Oasis',
        musicalKey: 'Em',
        capo: 2,
        status: 'started',
        minutes: 30,
        lastPracticedAt: '2026-07-01T10:00:00Z',
      },
    ]);
    expect(mockCalls).toHaveBeenCalledWith('student_repertoire', 'eq', 'student_id', 'p1');
  });

  it("prefers the student's own key and capo, capo 0 included", async () => {
    mockAnswers.student_repertoire = ok([row({ preferred_key: 'Am', capo_fret: 0 })]);
    expect((await getStudentHomeRepertoire('p1'))[0]).toMatchObject({ musicalKey: 'Am', capo: 0 });
  });

  it('leaves out a song that can no longer be read, and counts no practice as zero', async () => {
    mockAnswers.student_repertoire = ok([
      row({ songs: null }),
      row({ songs: [] }),
      row({ song_id: 's2', total_practice_minutes: null }),
    ]);
    const songs = await getStudentHomeRepertoire('p1');
    expect(songs.map((song) => [song.songId, song.minutes])).toEqual([['s2', 0]]);
  });

  it('is empty, with a warning, when the read fails', async () => {
    mockAnswers.student_repertoire = { data: null, error: { message: 'boom' } };
    expect(await getStudentHomeRepertoire('p1')).toEqual([]);
    expect(mockWarn).toHaveBeenCalledWith('[student-home] repertoire error', { error: 'boom' });
  });
});

describe('getStudentHomeActivity', () => {
  it('merges homework, stages and practice, newest first, up to the limit', async () => {
    mockAnswers.assignments = ok([
      {
        id: '1',
        title: 'Scales',
        created_at: '2026-07-04',
        song: { title: 'Wonderwall' },
        teacher: { full_name: 'Ann' },
      },
      { id: '2', title: 'Chords', created_at: '2026-07-01', song: null, teacher: null },
    ]);
    mockAnswers.song_status_history = ok([
      { id: '3', new_status: 'mastered', changed_at: '2026-07-05', songs: { title: 'Hey Jude' } },
      { id: '4', new_status: 'started', changed_at: '2026-07-03', songs: [{ title: 'Yellow' }] },
    ]);
    mockAnswers.practice_sessions = ok([
      { id: '5', duration_minutes: 25, created_at: '2026-07-02' },
      { id: '6', duration_minutes: null, created_at: '2026-06-01' },
    ]);

    const feed = await getStudentHomeActivity('p1');
    expect(
      feed.map((entry) => [entry.id, entry.kind, entry.actor, entry.object, entry.stage])
    ).toEqual([
      ['s-3', 'mastered', null, 'Hey Jude', 'mastered'],
      ['a-1', 'assignment', 'Ann', 'Wonderwall', null],
      ['s-4', 'stage', null, 'Yellow', 'started'],
      ['p-5', 'practice', null, '25', null],
      ['a-2', 'assignment', null, 'Chords', null],
    ]);
    expect((await getStudentHomeActivity('p1', 10)).at(-1)).toMatchObject({
      id: 'p-6',
      object: '0',
    });
  });

  it('asks for stages of songs that are still there, so a deleted one takes no place', async () => {
    await getStudentHomeActivity('p1', 3);
    expect(mockCalls).toHaveBeenCalledWith('song_status_history', 'is', 'songs.deleted_at', null);
    expect(mockCalls).toHaveBeenCalledWith('song_status_history', 'limit', 3);
  });

  it('shows the rest when one read fails', async () => {
    mockAnswers.assignments = { data: null, error: { message: 'boom' } };
    mockAnswers.song_status_history = { data: null, error: null };
    mockAnswers.practice_sessions = ok([
      { id: '5', duration_minutes: 25, created_at: '2026-07-02' },
    ]);
    expect(await getStudentHomeActivity('p1')).toHaveLength(1);
    expect(mockWarn).toHaveBeenCalledWith('[student-home] activity error', { error: 'boom' });
  });
});
