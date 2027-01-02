/**
 * calendar-lesson-sync: a lesson reaches the teacher's Google Calendar through
 * the teacher's auth id, which differs from `lessons.teacher_id` (a profile
 * id) for every account created since S2, and the event keeps the lesson's
 * length — the calendar sync reads a 60-minute default back as a resize.
 */

import {
  connectedGoogleUser,
  syncLessonCreation,
  syncLessonDeletion,
  syncLessonUpdate,
} from './calendar-lesson-sync';
import { logger } from '@/lib/logger';

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/lib/google', () => ({
  createGoogleCalendarEvent: (...args: unknown[]) => mockCreate(...args),
  updateGoogleCalendarEvent: (...args: unknown[]) => mockUpdate(...args),
  deleteGoogleCalendarEvent: (...args: unknown[]) => mockDelete(...args),
}));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn(), warn: jest.fn() } }));
const mockHasConnectedGoogle = jest.fn();
jest.mock('./calendar-teacher-connection', () => ({
  hasConnectedGoogle: (authUserId: string) => mockHasConnectedGoogle(authUserId),
}));

const TEACHER_PROFILE = 'profile-teacher';
const TEACHER_AUTH = 'auth-teacher';
const STUDENT_PROFILE = 'profile-student';

type Row = Record<string, unknown> | null;
interface Tables {
  /** Rows by `id`: the teacher's and the student's profile. */
  profiles?: Record<string, Row>;
  user_integrations?: Row;
  lessons?: Row;
  /** The database's rules refuse the lesson update (no row, no error). */
  isIdRefused?: boolean;
  /** The teacher's integration cannot be read. */
  isConnectionUnreadable?: boolean;
  /** Reading the lesson throws: the network is down. */
  isLessonLost?: boolean;
}

/**
 * A client whose `.single()` answers from `tables`; records lesson updates. As
 * under RLS for an admin, it shows nobody's integration.
 */
function client(overrides: Tables = {}) {
  const tables: Tables = {
    profiles: {
      [TEACHER_PROFILE]: { user_id: TEACHER_AUTH },
      [STUDENT_PROFILE]: { email: 'student@example.com' },
    },
    user_integrations: { access_token: 'token' },
    lessons: { google_event_id: 'evt-1', teacher_id: TEACHER_PROFILE },
    ...overrides,
  };
  const lessonUpdates: unknown[] = [];
  const lessonRow = (table: string) => (table === 'lessons' ? (tables.lessons ?? null) : null);
  mockHasConnectedGoogle.mockImplementation(async (authUserId: string) => {
    if (tables.isConnectionUnreadable) throw new Error('not read');
    return authUserId === TEACHER_AUTH && !!tables.user_integrations?.access_token;
  });
  const from = (table: 'profiles' | 'user_integrations' | 'lessons') => {
    let id: unknown;
    const chain = {
      select: () => chain,
      eq: (column: string, value: unknown) => {
        if (column === 'id') id = value;
        return chain;
      },
      single: async () => {
        if (table === 'lessons' && tables.isLessonLost) throw new Error('network down');
        const row =
          table === 'profiles' ? (tables.profiles?.[id as string] ?? null) : lessonRow(table);
        return { data: row, error: row ? null : { code: 'PGRST116' } };
      },
      update: (values: unknown) => {
        lessonUpdates.push(values);
        const result = { data: tables.isIdRefused ? [] : [{ id }], error: null };
        const written = {
          eq: () => written,
          select: async () => result,
          then: (resolve: (r: unknown) => void) => resolve(result),
        };
        return written;
      },
    };
    return chain;
  };
  return { supabase: { from } as never, lessonUpdates };
}

const lesson = {
  id: 'lesson-1',
  title: 'Guitar',
  scheduled_at: '2026-12-01T17:00:00Z',
  notes: 'Bring a capo',
  student_id: STUDENT_PROFILE,
  teacher_id: TEACHER_PROFILE,
  google_event_id: 'evt-1',
  duration_minutes: 45,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCreate.mockResolvedValue({ eventId: 'evt-new' });
});

/** What Google answers for an event it no longer has. */
const gone = () => Object.assign(new Error('Gone'), { code: 410 });

/** Why a teacher's lessons go to no calendar. */
const NOT_CONNECTED: [string, Tables][] = [
  ['the teacher has not connected Google', { user_integrations: null }],
  ['the stored token is empty', { user_integrations: { access_token: '' } }],
  [
    'the teacher profile has no account behind it',
    { profiles: { [TEACHER_PROFILE]: { user_id: null } } },
  ],
  ['the teacher profile is missing', { profiles: {} }],
];

describe('connectedGoogleUser', () => {
  it('gives the auth id of a teacher who connected Google', async () => {
    await expect(connectedGoogleUser(client().supabase, TEACHER_PROFILE)).resolves.toBe(
      TEACHER_AUTH
    );
  });

  it.each(NOT_CONNECTED)('gives null when %s', async (_case, tables) => {
    await expect(connectedGoogleUser(client(tables).supabase, TEACHER_PROFILE)).resolves.toBeNull();
  });

  it('throws when the connection cannot be read: that is not "not connected"', async () => {
    const { supabase } = client({ isConnectionUnreadable: true });

    await expect(connectedGoogleUser(supabase, TEACHER_PROFILE)).rejects.toThrow('not read');
  });
});

describe('syncLessonCreation', () => {
  it('creates the event, with the lesson’s length, in the account of the teacher’s auth id', async () => {
    const { supabase, lessonUpdates } = client();

    await syncLessonCreation(supabase, lesson);

    expect(mockCreate).toHaveBeenCalledWith(TEACHER_AUTH, {
      title: 'Guitar',
      scheduled_at: lesson.scheduled_at,
      notes: 'Bring a capo',
      student_email: 'student@example.com',
      duration_minutes: 45,
    });
    expect(lessonUpdates).toEqual([{ google_event_id: 'evt-new' }]);
  });

  it('sends the title as written and an empty note as no note', async () => {
    await syncLessonCreation(client().supabase, { ...lesson, title: 'Żółć 🎸', notes: '' });

    expect(mockCreate).toHaveBeenCalledWith(TEACHER_AUTH, {
      title: 'Żółć 🎸',
      scheduled_at: lesson.scheduled_at,
      notes: undefined,
      student_email: 'student@example.com',
      duration_minutes: 45,
    });
  });

  it('leaves notes and length to Google’s defaults when the lesson has none', async () => {
    await syncLessonCreation(client().supabase, { ...lesson, notes: null, duration_minutes: null });

    expect(mockCreate).toHaveBeenCalledWith(
      TEACHER_AUTH,
      expect.objectContaining({ notes: undefined, duration_minutes: undefined })
    );
  });

  it.each(NOT_CONNECTED)('does nothing when %s', async (_case, tables) => {
    await expect(syncLessonCreation(client(tables).supabase, lesson)).resolves.toEqual({
      failed: false,
    });

    expect(mockCreate).not.toHaveBeenCalled();
  });

  it.each<[string, Row]>([
    ['no profile to read', null],
    ['no address', { email: null }],
    ['an empty address', { email: '' }],
  ])('skips a student with %s and says why', async (_case, student) => {
    const { supabase } = client({
      profiles: { [TEACHER_PROFILE]: { user_id: TEACHER_AUTH }, [STUDENT_PROFILE]: student },
    });

    await expect(syncLessonCreation(supabase, lesson)).resolves.toEqual({ failed: true });

    expect(mockCreate).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('student has no email'));
  });

  it.each([
    ['an error', new Error('Google API error')],
    ['a 401', Object.assign(new Error('Invalid Credentials'), { code: 401 })],
    ['a plain text', 'boom'],
  ])('Google fails with %s: logged without the address, no id stored', async (_case, failure) => {
    mockCreate.mockRejectedValue(failure);
    const { supabase, lessonUpdates } = client();

    await expect(syncLessonCreation(supabase, lesson)).resolves.toEqual({ failed: true });

    expect(mockCreate).toHaveBeenCalledTimes(1);
    expect(lessonUpdates).toEqual([]);
    const logged = jest.mocked(logger.error).mock.calls;
    expect(logged).toEqual([['Failed to sync lesson to Google Calendar:', failure]]);
    // An Error is `{}` in JSON: its text is read on its own.
    expect(logged.flat().map(String).join(' ')).not.toContain('example.com');
  });
});

describe('syncLessonUpdate', () => {
  it('a moved lesson sends the saved start and length', async () => {
    await syncLessonUpdate(client().supabase, lesson, { scheduled_at: lesson.scheduled_at });

    expect(mockUpdate).toHaveBeenCalledWith(TEACHER_AUTH, 'evt-1', {
      title: undefined,
      notes: undefined,
      scheduled_at: lesson.scheduled_at,
      duration_minutes: 45,
    });
  });

  it('a new length alone moves the event’s end', async () => {
    await syncLessonUpdate(
      client().supabase,
      { ...lesson, duration_minutes: 30 },
      {
        duration_minutes: 30,
      }
    );

    expect(mockUpdate).toHaveBeenCalledWith(
      TEACHER_AUTH,
      'evt-1',
      expect.objectContaining({ scheduled_at: lesson.scheduled_at, duration_minutes: 30 })
    );
  });

  it('a lesson without a length keeps Google’s default', async () => {
    await syncLessonUpdate(
      client().supabase,
      { ...lesson, duration_minutes: null },
      {
        scheduled_at: lesson.scheduled_at,
      }
    );

    expect(mockUpdate).toHaveBeenCalledWith(
      TEACHER_AUTH,
      'evt-1',
      expect.objectContaining({ duration_minutes: undefined })
    );
  });

  it('a length cleared to nothing sends the saved start and no length', async () => {
    const unlimited = { ...lesson, duration_minutes: null };
    await syncLessonUpdate(client().supabase, unlimited, { duration_minutes: null });

    expect(mockUpdate).toHaveBeenCalledWith(TEACHER_AUTH, 'evt-1', {
      title: undefined,
      notes: undefined,
      scheduled_at: lesson.scheduled_at,
      duration_minutes: undefined,
    });
  });

  it.each([
    ['a new title', { title: 'Renamed' }, { title: 'Renamed', notes: undefined }],
    [
      'a new title and notes',
      { title: 'Renamed', notes: 'New notes' },
      { title: 'Renamed', notes: 'New notes' },
    ],
  ])('%s leaves the event’s time alone', async (_case, updates, sent) => {
    await syncLessonUpdate(client().supabase, lesson, updates);

    expect(mockUpdate.mock.calls).toStrictEqual([[TEACHER_AUTH, 'evt-1', sent]]);
  });

  it.each([
    ['no event id', null],
    ['an empty event id', ''],
  ])('does nothing for a lesson with %s', async (_case, google_event_id) => {
    await expect(
      syncLessonUpdate(client().supabase, { ...lesson, google_event_id }, { title: 'Renamed' })
    ).resolves.toEqual({ failed: false });

    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('does nothing when the teacher has not connected Google', async () => {
    await syncLessonUpdate(client({ user_integrations: null }).supabase, lesson, { title: 'X' });

    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('says so when the teacher’s connection cannot be read', async () => {
    const { supabase } = client({ isConnectionUnreadable: true });

    await expect(syncLessonUpdate(supabase, lesson, { title: 'X' })).resolves.toEqual({
      failed: true,
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ['an error', new Error('Google API error')],
    ['a 410: it no longer has the event', gone()],
  ])('Google answers with %s: logged, the edit goes on', async (_case, failure) => {
    mockUpdate.mockRejectedValue(failure);
    const { supabase, lessonUpdates } = client();

    await expect(
      syncLessonUpdate(supabase, Object.freeze({ ...lesson }), { title: 'X' })
    ).resolves.toEqual({ failed: true });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(lessonUpdates).toEqual([]);
    expect(logger.error).toHaveBeenCalledWith('Failed to update Google Calendar event:', failure);
  });
});

describe('syncLessonUpdate: cancelling and restoring', () => {
  const cancelled = { ...lesson, status: 'CANCELLED' };
  const restored = { ...lesson, status: 'SCHEDULED' };

  it('deletes the event of a cancelled lesson and forgets its id', async () => {
    const { supabase, lessonUpdates } = client();

    await expect(syncLessonUpdate(supabase, cancelled, {})).resolves.toEqual({ failed: false });

    expect(mockDelete).toHaveBeenCalledWith(TEACHER_AUTH, 'evt-1');
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(lessonUpdates).toEqual([{ google_event_id: null }]);
  });

  it('keeps the id when the event could not be deleted', async () => {
    mockDelete.mockRejectedValueOnce(new Error('Google API error'));
    const { supabase, lessonUpdates } = client();

    await expect(syncLessonUpdate(supabase, cancelled, {})).resolves.toEqual({ failed: true });
    expect(lessonUpdates).toEqual([]);
  });

  it('creates an event for a restored lesson', async () => {
    const { supabase, lessonUpdates } = client();

    await syncLessonUpdate(supabase, { ...restored, google_event_id: null }, {}, 'CANCELLED');

    expect(mockCreate).toHaveBeenCalled();
    expect(lessonUpdates).toEqual([{ google_event_id: 'evt-new' }]);
  });

  it('replaces an old event that Google no longer has', async () => {
    mockDelete.mockRejectedValueOnce(gone());
    const { supabase, lessonUpdates } = client();

    await syncLessonUpdate(supabase, restored, {}, 'CANCELLED');

    expect(lessonUpdates).toEqual([{ google_event_id: null }, { google_event_id: 'evt-new' }]);
  });

  it('creates nothing for a scheduled lesson that never had an event', async () => {
    await syncLessonUpdate(
      client().supabase,
      { ...restored, google_event_id: null },
      {},
      'SCHEDULED'
    );

    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('creates nothing for a lesson saved as cancelled', async () => {
    await syncLessonCreation(client().supabase, cancelled);

    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('deletes the new event when its id cannot be stored', async () => {
    const { supabase } = client({ isIdRefused: true });

    await expect(syncLessonCreation(supabase, lesson)).resolves.toEqual({ failed: true });
    expect(mockDelete).toHaveBeenCalledWith(TEACHER_AUTH, 'evt-new');
  });
});

describe('syncLessonDeletion', () => {
  it('deletes the event through the auth id', async () => {
    await syncLessonDeletion(client().supabase, 'lesson-1');

    expect(mockDelete).toHaveBeenCalledWith(TEACHER_AUTH, 'evt-1');
  });

  it.each<[string, Tables]>([
    ['the lesson is missing', { lessons: null }],
    [
      'the lesson never reached Google',
      { lessons: { google_event_id: null, teacher_id: TEACHER_PROFILE } },
    ],
    ['the teacher has not connected Google', { user_integrations: null }],
    ['the lesson cannot be read', { isLessonLost: true }],
  ])('does nothing when %s', async (_case, tables) => {
    await expect(syncLessonDeletion(client(tables).supabase, 'lesson-1')).resolves.toBeUndefined();

    expect(mockDelete).not.toHaveBeenCalled();
  });

  it.each([
    ['an error', new Error('Google API error')],
    ['a 410: the event is gone already', gone()],
  ])('Google answers with %s: logged, the deletion goes on', async (_case, failure) => {
    mockDelete.mockRejectedValue(failure);

    await expect(syncLessonDeletion(client().supabase, 'lesson-1')).resolves.toBeUndefined();
    expect(mockDelete.mock.calls).toEqual([[TEACHER_AUTH, 'evt-1']]);
    expect(logger.error).toHaveBeenCalledWith('Failed to delete Google Calendar event:', failure);
  });
});
