/**
 * getSongCardProgress: only a student from the viewer's roster is honoured, a lesson only when it is that
 * student's, and the part labels come from where marks are keyed (song_segments), not from the card.
 */

import { createClient } from '@/lib/supabase/server';

import { getStudentOptions } from './lesson-form-data';
import { getSongCardProgress } from './song-card-progress';
import { getSongPartLabels, getSongProgressMarks } from './song-part-progress';

jest.mock('@/lib/logger', () => ({ logger: { warn: jest.fn(), error: jest.fn() } }));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('./lesson-form-data', () => ({ getStudentOptions: jest.fn() }));
jest.mock('./song-part-progress', () => ({
  getSongProgressMarks: jest.fn(),
  getSongPartLabels: jest.fn(),
}));

const STUDENT = '11111111-1111-4111-8111-111111111111';
const OTHER = '44444444-4444-4444-8444-444444444444';
const LESSON = '33333333-3333-4333-8333-333333333333';
const viewer = { profileId: 'teacher-1', isAdmin: false };
const MARK = { partLabel: 'A', tempoPercent: 75, markedAt: '2026-11-25T10:00:00Z' };

/** The lessons query: records the filters and answers with `row`. */
function lessonsClient(row: { id: string } | null) {
  const filters: [string, unknown][] = [];
  const chain = {
    select: () => chain,
    eq: (column: string, value: unknown) => (filters.push([column, value]), chain),
    is: () => chain,
    maybeSingle: () => Promise.resolve({ data: row, error: null }),
  };
  jest.mocked(createClient).mockResolvedValue({ from: () => chain } as never);
  return filters;
}

beforeEach(() => {
  jest.mocked(getStudentOptions).mockResolvedValue([{ id: STUDENT, name: 'Ala', email: null }]);
  jest.mocked(getSongProgressMarks).mockReset().mockResolvedValue([MARK]);
  jest.mocked(getSongPartLabels).mockReset().mockResolvedValue(['A', 'B']);
  jest.mocked(createClient).mockReset();
});

describe('getSongCardProgress', () => {
  it("loads the student's marks, the stored part labels and a lesson of that student", async () => {
    const filters = lessonsClient({ id: LESSON });
    const result = await getSongCardProgress('song-1', viewer, {
      student: STUDENT,
      lesson: LESSON,
    });
    expect(result).toMatchObject({
      studentId: STUDENT,
      lessonId: LESSON,
      partLabels: ['A', 'B'],
      marks: [MARK],
    });
    expect(getSongProgressMarks).toHaveBeenCalledWith(STUDENT, 'song-1');
    expect(getSongPartLabels).toHaveBeenCalledWith('song-1');
    expect(filters).toEqual([
      ['id', LESSON],
      ['student_id', STUDENT],
    ]);
  });

  it('drops a lesson that is not the picked student’s (or not visible to the viewer)', async () => {
    lessonsClient(null);
    const result = await getSongCardProgress('song-1', viewer, {
      student: STUDENT,
      lesson: LESSON,
    });
    expect(result.lessonId).toBeNull();
    expect(result.studentId).toBe(STUDENT);
  });

  it('ignores a student outside the roster and then any lesson, but still returns the parts', async () => {
    const result = await getSongCardProgress('song-1', viewer, { student: OTHER, lesson: LESSON });
    expect(result).toMatchObject({ studentId: null, lessonId: null, marks: [] });
    expect(result.partLabels).toEqual(['A', 'B']);
    expect(getSongProgressMarks).not.toHaveBeenCalled();
    expect(createClient).not.toHaveBeenCalled();
  });

  it('drops a lesson that is not an id without asking the database', async () => {
    const result = await getSongCardProgress('song-1', viewer, {
      student: [STUDENT],
      lesson: 'nope',
    });
    expect(result.lessonId).toBeNull();
    expect(result.studentId).toBe(STUDENT);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('passes on that the parts could not be read', async () => {
    jest.mocked(getSongPartLabels).mockResolvedValue(null);
    const result = await getSongCardProgress('song-1', viewer, { student: STUDENT });
    expect(result.partLabels).toBeNull();
  });
});
