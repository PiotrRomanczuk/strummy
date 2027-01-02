/**
 * The homework page's reads: how an answer of the database becomes what the page
 * shows, and what is left of it when a query fails. Which rows are read is
 * checked on the real database: assignment-detail-queries.rls.test.ts and, for
 * the practice days, lib/testing/rls/practice-days.rls.test.ts.
 *
 * @see lib/services/assignment-detail-queries.ts
 */
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { fakeSupabase, type QueryResult } from '@/lib/testing/query-chain-mock';
import {
  getAssignmentDetail,
  getAssignmentHistory,
  getPracticeWeek,
} from '../assignment-detail-queries';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const answer = (table: string, result: QueryResult) => {
  const { client, calls } = fakeSupabase({ [table]: [result] });
  jest.mocked(createClient).mockResolvedValue(client as never);
  return calls;
};
const failed = (code: string) => ({ data: null, error: { message: 'boom', code } });

beforeEach(() => jest.clearAllMocks());

describe('getAssignmentDetail', () => {
  const BARE = {
    id: 'a1',
    title: 'Learn C major',
    status: 'not_started',
    teacher_id: 't1',
    student_id: 's1',
    created_at: '2026-07-10T00:00:00Z',
    updated_at: '2026-07-15T00:00:00Z',
  };
  const BARE_DETAIL = {
    id: 'a1',
    title: 'Learn C major',
    description: null,
    status: 'not_started',
    dueDate: null,
    teacherId: 't1',
    studentId: 's1',
    studentName: null,
    studentEmail: null,
    teacherName: null,
    song: null,
    lesson: null,
    checklist: [],
    chordDrill: null,
    chordDrillResult: null,
    dailyTargetMinutes: null,
    submissionType: 'self_report',
    createdAt: '2026-07-10T00:00:00Z',
    updatedAt: '2026-07-15T00:00:00Z',
  };

  it.each([
    ['left out', {}],
    ['null', { student: null, teacher: null, song: null, lesson: null, checklist: null }],
    ['an empty list', { student: [], teacher: [], song: [], lesson: [] }],
  ])('maps what is missing to null and no steps: %s', async (_how, joins) => {
    answer('assignments', { data: { ...BARE, ...joins } });
    expect(await getAssignmentDetail('a1')).toEqual(BARE_DETAIL);
  });

  const PEOPLE = {
    student: { full_name: 'Bob', email: null },
    teacher: { full_name: 'Alice' },
    song: { id: 'song1', title: 'Untitled riff', author: null },
    lesson: { id: 'lesson1', scheduled_at: null },
  };
  it.each([
    ['as an object', PEOPLE],
    [
      'as a list',
      Object.fromEntries(Object.entries(PEOPLE).map(([name, joined]) => [name, [joined]])),
    ],
  ])('maps the people, the song and the lesson that come %s', async (_how, joins) => {
    answer('assignments', { data: { ...BARE, ...joins } });
    expect(await getAssignmentDetail('a1')).toEqual({
      ...BARE_DETAIL,
      studentName: 'Bob',
      teacherName: 'Alice',
      song: { id: 'song1', title: 'Untitled riff', author: null, chords: null },
      lesson: { id: 'lesson1', scheduledAt: null },
    });
  });

  it('is null and logs the reason when the query fails', async () => {
    answer('assignments', failed('57014'));
    expect(await getAssignmentDetail('a1')).toBeNull();
    expect(jest.mocked(logger.warn).mock.calls).toEqual([
      ['[assignment-detail-queries] error', { error: 'boom', code: '57014' }],
    ]);
  });

  it('is null without a log line when there is no such homework', async () => {
    answer('assignments', failed('PGRST116'));
    expect(await getAssignmentDetail('a1')).toBeNull();
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

describe('getAssignmentHistory', () => {
  it('puts the kind of change into words', async () => {
    const change = (change_type: string, new_data: object | null) => ({ change_type, new_data });
    answer('assignment_history', {
      data: [
        change('created', { status: 'not_started' }),
        change('status_changed', { status: 'in_progress' }),
        change('status_changed', null),
        change('custom_event', { status: 'in_progress' }),
      ],
    });
    expect((await getAssignmentHistory('a1')).map((entry) => entry.label)).toEqual([
      'Created',
      'Status changed to in progress',
      'status changed',
      'custom event',
    ]);
  });

  it('is empty and logs the reason when the query fails', async () => {
    answer('assignment_history', failed('57014'));
    expect(await getAssignmentHistory('a1')).toEqual([]);
    expect(jest.mocked(logger.warn).mock.calls).toEqual([
      ['[assignment-detail-queries] history error', { error: 'boom', code: '57014' }],
    ]);
  });

  it('is empty for an answer without rows, and logs nothing', async () => {
    answer('assignment_history', { data: null });
    expect(await getAssignmentHistory('a1')).toEqual([]);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

describe('getPracticeWeek', () => {
  // A Monday, so the seven days start on the Tuesday before.
  const NOW = new Date('2026-07-20T12:00:00Z');

  it('adds up a day, and leaves out a session without minutes or from another week', async () => {
    const session = (created_at: string, duration_minutes: number | null) => ({
      created_at,
      duration_minutes,
    });
    answer('practice_sessions', {
      data: [
        session('2026-07-20T08:00:00Z', 10),
        session('2026-07-20T09:00:00Z', 15),
        session('2026-07-17T10:00:00Z', null),
        session('2026-07-14T10:00:00Z', 20),
        session('2026-07-11T10:00:00Z', 99),
      ],
    });
    expect(await getPracticeWeek('s1', null, NOW)).toEqual([
      { label: 'Tu', minutes: 20 },
      { label: 'We', minutes: 0 },
      { label: 'Th', minutes: 0 },
      { label: 'Fr', minutes: 0 },
      { label: 'Sa', minutes: 0 },
      { label: 'Su', minutes: 0 },
      { label: 'Mo', minutes: 25 },
    ]);
  });

  // The read stops at 500 sessions in no order: without this bound, a long history
  // could push this week's out.
  it('reads from the start of the first day, in studio time', async () => {
    const calls = answer('practice_sessions', { data: [] });
    await getPracticeWeek('s1', null, NOW);
    expect(calls('practice_sessions', 'gte')).toEqual([['created_at', '2026-07-13T22:00:00.000Z']]);
  });

  it('is a week of zeros and a log line when the query fails', async () => {
    answer('practice_sessions', failed('57014'));
    const week = await getPracticeWeek('s1', 'song1', NOW);
    expect(week.map((day) => day.minutes)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(jest.mocked(logger.warn).mock.calls).toEqual([
      ['[assignment-detail-queries] practice week error', { error: 'boom' }],
    ]);
  });
});
