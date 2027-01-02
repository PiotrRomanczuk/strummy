/**
 * The lesson page's reads: how an answer of the database becomes what the page
 * shows, and what is left of it when a query fails. Which rows are read, and in
 * what order: lesson-detail-queries.rls.test.ts.
 *
 * @see lib/services/lesson-detail-queries.ts
 */
import { logger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { fakeSupabase, type QueryResult } from '@/lib/testing/query-chain-mock';
import {
  getLessonAssignments,
  getLessonContinuity,
  getLessonDetail,
  getLessonHistory,
  getLessonSongHistory,
} from '../lesson-detail-queries';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn() },
}));

const answer = (table: string, result: QueryResult) =>
  jest.mocked(createClient).mockResolvedValue(fakeSupabase({ [table]: [result] }).client as never);
const failed = (code: string) => ({ data: null, error: { message: 'boom', code } });
const logged = () => jest.mocked(logger.warn).mock.calls;

beforeEach(() => jest.clearAllMocks());

describe('getLessonDetail', () => {
  const LESSON = {
    id: 'l1',
    scheduled_at: '2026-07-20T10:00:00Z',
    status: 'SCHEDULED',
    absence_billable: false,
    teacher_id: 't1',
    student_id: 's1',
  };
  const BARE_DETAIL = {
    id: 'l1',
    scheduledAt: '2026-07-20T10:00:00Z',
    status: 'SCHEDULED',
    isAbsenceBillable: false,
    title: null,
    notes: null,
    summary: null,
    summarySentAt: null,
    isSummaryDraft: false,
    lessonTeacherNumber: null,
    durationMinutes: null,
    format: null,
    teacherId: 't1',
    teacherName: null,
    teacherColor: null,
    studentId: 's1',
    studentName: null,
    studentEmail: null,
    studentLevel: null,
    studentColor: null,
    songs: [],
  };

  it('maps what is missing to null and no songs', async () => {
    answer('lessons', { data: { ...LESSON, teacher: null, student: null, lesson_songs: null } });
    expect(await getLessonDetail('l1')).toEqual(BARE_DETAIL);
  });

  it('maps people and songs that come as a list, and leaves out a song it cannot read', async () => {
    answer('lessons', {
      data: {
        ...LESSON,
        teacher: [{ full_name: 'Sarah', avatar_color: '#2f4858' }],
        student: [
          {
            full_name: 'Emma',
            email: 'emma@example.com',
            skill_level: 'beginner',
            avatar_color: '#c08a3e',
          },
        ],
        lesson_songs: [
          { song_id: 'sg1', status: null, songs: [{ title: 'Riff', author: null, key: null }] },
          { song_id: 'sg2', status: 'mastered', songs: null },
          { song_id: 'sg3', status: 'mastered', songs: [] },
        ],
      },
    });
    expect(await getLessonDetail('l1')).toEqual({
      ...BARE_DETAIL,
      teacherName: 'Sarah',
      teacherColor: '#2f4858',
      studentName: 'Emma',
      studentEmail: 'emma@example.com',
      studentLevel: 'beginner',
      studentColor: '#c08a3e',
      songs: [
        {
          songId: 'sg1',
          title: 'Riff',
          author: null,
          key: null,
          status: null,
          notes: null,
          releaseYear: null,
        },
      ],
    });
  });

  const DRAFT = { body: 'Szkic', updated_at: '2026-07-20T15:00:00Z' };
  it.each([
    ['a draft', { lesson_summary_drafts: DRAFT }, 'Szkic', true],
    [
      'a draft written after an earlier text was sent',
      {
        lesson_summary_drafts: DRAFT,
        summary: 'Wysłane',
        summary_generated_at: '2026-07-20T12:00:00Z',
        summary_sent_at: '2026-07-20T12:00:00Z',
      },
      'Szkic',
      true,
    ],
    [
      'a sent text from a draft older than it',
      {
        lesson_summary_drafts: DRAFT,
        summary: 'Wysłane później',
        summary_generated_at: '2026-07-20T18:00:00Z',
        summary_sent_at: '2026-07-20T18:00:01Z',
      },
      'Wysłane później',
      false,
    ],
    [
      'the text as it was sent',
      {
        summary: 'Wysłane',
        summary_generated_at: '2026-07-20T12:00:00Z',
        summary_sent_at: '2026-07-20T12:00:00Z',
      },
      'Wysłane',
      false,
    ],
    [
      'a sent text from before its last edit was recorded',
      { summary: 'Wysłane', summary_generated_at: null, summary_sent_at: '2026-07-20T12:00:00Z' },
      'Wysłane',
      false,
    ],
    [
      'an older row whose text changed after it was sent',
      {
        summary: 'Zmienione',
        summary_generated_at: '2026-07-20T12:00:01Z',
        summary_sent_at: '2026-07-20T12:00:00Z',
      },
      'Zmienione',
      true,
    ],
  ])('tells %s from what the student was sent', async (_what, message, summary, isDraft) => {
    answer('lessons', { data: { ...LESSON, ...message } });
    expect(await getLessonDetail('l1')).toMatchObject({ summary, isSummaryDraft: isDraft });
  });

  it.each([
    ['there is no such lesson', 'PGRST116'],
    ['the address holds something that is not an id', '22P02'],
  ])('is null without a log line when %s', async (_why, code) => {
    answer('lessons', failed(code));
    expect(await getLessonDetail('missing')).toBeNull();
    expect(logged()).toEqual([]);
  });

  it('is null and logs the reason when the query fails', async () => {
    answer('lessons', failed('57014'));
    expect(await getLessonDetail('l1')).toBeNull();
    expect(logged()).toEqual([['[lesson-detail-queries] error', { error: 'boom', code: '57014' }]]);
  });
});

const BEFORE = '2026-07-20T10:00:00Z';
describe.each<[string, string, () => Promise<unknown>, object, [string, object]]>([
  [
    'getLessonAssignments',
    'assignments',
    () => getLessonAssignments('l1'),
    [],
    ['[lesson-detail-queries] assignments error', { error: 'boom', code: '57014' }],
  ],
  [
    'getLessonContinuity',
    'lessons',
    () => getLessonContinuity('s1', 'l1', BEFORE),
    [],
    ['[lesson-detail-queries] continuity error', { error: 'boom', code: '57014' }],
  ],
  [
    'getLessonHistory',
    'lesson_history',
    () => getLessonHistory('l1'),
    [],
    ['[lesson-detail-queries] history error', { error: 'boom', code: '57014' }],
  ],
  [
    'getLessonSongHistory',
    'lesson_songs',
    () => getLessonSongHistory('s1', ['sg1'], BEFORE),
    {},
    ['[lesson-detail-queries] song history error', { error: 'boom' }],
  ],
])('%s', (_name, table, read, empty, warning) => {
  it('is empty and logs the reason when the query fails', async () => {
    answer(table, failed('57014'));
    expect(await read()).toEqual(empty);
    expect(logged()).toEqual([warning]);
  });

  it('is empty for an answer without rows, and logs nothing', async () => {
    answer(table, { data: null });
    expect(await read()).toEqual(empty);
    expect(logged()).toEqual([]);
  });
});

it('getLessonAssignments reads homework without a status as not started', async () => {
  answer('assignments', { data: [{ id: 'a1', title: 'Bridge', due_date: null, status: null }] });
  expect(await getLessonAssignments('l1')).toEqual([
    { id: 'a1', title: 'Bridge', dueDate: null, status: 'not_started' },
  ]);
});

it('getLessonContinuity reads a lesson without a status as scheduled', async () => {
  answer('lessons', { data: [{ id: 'l0', scheduled_at: '2026-07-06T10:00:00Z', status: null }] });
  expect(await getLessonContinuity('s1', 'l1', BEFORE)).toEqual([
    {
      id: 'l0',
      lessonTeacherNumber: null,
      scheduledAt: '2026-07-06T10:00:00Z',
      title: null,
      notes: null,
      status: 'SCHEDULED',
    },
  ]);
});

it('getLessonHistory puts the kind of change into words', async () => {
  const change = (change_type: string, new_data: object | null) => ({ change_type, new_data });
  answer('lesson_history', {
    data: [
      change('created', { status: 'SCHEDULED' }),
      change('status_changed', { status: 'in_progress' }),
      change('status_changed', null),
      change('rescheduled', { status: 'SCHEDULED' }),
    ],
  });
  expect((await getLessonHistory('l1')).map((entry) => entry.label)).toEqual([
    'Created',
    'Status changed to in progress',
    'status changed',
    'rescheduled',
  ]);
});

it('getLessonSongHistory takes a lesson that comes as a list, and skips a row without one', async () => {
  const row = { song_id: 'sg1', status: null, notes: null };
  answer('lesson_songs', {
    data: [
      { ...row, lesson: null },
      { ...row, lesson: [{ scheduled_at: '2026-06-15T10:00:00Z' }] },
      { ...row, song_id: 'sg2', lesson: null },
    ],
  });
  expect(await getLessonSongHistory('s1', ['sg1', 'sg2'], BEFORE)).toEqual({
    sg1: [{ date: '2026-06-15T10:00:00Z', status: null, notes: null }],
  });
});

it('getLessonSongHistory asks nothing for a lesson without songs', async () => {
  jest.mocked(createClient).mockRejectedValue(new Error('no query expected'));
  expect(await getLessonSongHistory('s1', [], BEFORE)).toEqual({});
});
