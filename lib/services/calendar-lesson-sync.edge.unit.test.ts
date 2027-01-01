import {
  connectedGoogleUser,
  hasGoogleIntegration,
  syncLessonCreation,
  syncLessonDeletion,
  syncLessonUpdate,
} from './calendar-lesson-sync';
import {
  createGoogleCalendarEvent,
  deleteGoogleCalendarEvent,
  updateGoogleCalendarEvent,
} from '@/lib/google';
import { logger } from '@/lib/logger';

jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));
jest.mock('@/lib/google', () => ({
  createGoogleCalendarEvent: jest.fn(),
  updateGoogleCalendarEvent: jest.fn(),
  deleteGoogleCalendarEvent: jest.fn(),
}));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const mockHasConnectedGoogle = jest.fn();
jest.mock('./calendar-teacher-connection', () => ({
  hasConnectedGoogle: (authUserId: string) => mockHasConnectedGoogle(authUserId),
}));

type Result = { data: unknown; error: { message: string } | null };
type Client = Parameters<typeof syncLessonDeletion>[0];

/**
 * Each table answers every `single()` with its own result; `lessons` also records
 * updates. The teacher's Google connection is read from `user_integrations`.
 */
function fakeClient(tables: Partial<Record<string, Result | Error>>) {
  const lessonUpdates: unknown[] = [];
  const client = {
    from: (table: string) => {
      const query: Record<string, unknown> = {};
      for (const m of ['select', 'eq']) query[m] = () => query;
      query.update = (patch: unknown) => {
        lessonUpdates.push(patch);
        return query;
      };
      query.single = async () => {
        const answer = tables[table];
        if (answer instanceof Error) throw answer;
        return answer ?? { data: null, error: { message: 'no row' } };
      };
      query.then = (resolve: (r: Result) => void) => resolve({ data: [{}], error: null });
      return query;
    },
  } as unknown as Client;
  mockHasConnectedGoogle.mockImplementation(async () => {
    const answer = tables.user_integrations as Result | undefined;
    if (answer?.error) throw new Error('not read');
    return !!(answer?.data as { access_token?: string } | null)?.access_token;
  });
  return { client, lessonUpdates };
}

const connected = {
  profiles: { data: { user_id: 'auth-1', email: 'student@example.com' }, error: null },
  user_integrations: { data: { access_token: 'present' }, error: null },
};

const lessonData = {
  id: 'lesson-1',
  title: 'Lekcja 🎸',
  scheduled_at: '2026-03-29T00:30:00Z',
  student_id: 'student-1',
  teacher_id: 'teacher-1',
  google_event_id: 'ev-1',
  duration_minutes: 45,
};

beforeEach(() => {
  jest.clearAllMocks();
  (createGoogleCalendarEvent as jest.Mock).mockResolvedValue({ eventId: 'ev-new' });
});

describe('connectedGoogleUser / hasGoogleIntegration: edges', () => {
  it.each([
    ['no profile row', { profiles: { data: null, error: { message: 'none' } } }],
    ['a profile without an auth id', { profiles: { data: { user_id: null }, error: null } }],
    [
      'an integration row with an empty access token',
      { ...connected, user_integrations: { data: { access_token: '' }, error: null } },
    ],
    ['no integration row', { ...connected, user_integrations: { data: null, error: null } }],
  ])('gives null for %s', async (_label, tables) => {
    const { client } = fakeClient(tables);
    await expect(connectedGoogleUser(client, 'teacher-1')).resolves.toBeNull();
  });

  it('throws when the integration cannot be read: that is not "not connected"', async () => {
    const { client } = fakeClient({
      ...connected,
      user_integrations: { data: null, error: { message: 'x' } },
    });
    await expect(connectedGoogleUser(client, 'teacher-1')).rejects.toThrow('not read');
  });

  it('hasGoogleIntegration is false for an unknown user id of 10 000 characters', async () => {
    const { client } = fakeClient({});
    await expect(hasGoogleIntegration(client, 'u'.repeat(10_000))).resolves.toBe(false);
  });
});

describe('syncLessonCreation: edges', () => {
  it('never reaches Google for a teacher without a connection', async () => {
    const { client } = fakeClient({});
    await syncLessonCreation(client, lessonData);
    expect(createGoogleCalendarEvent).not.toHaveBeenCalled();
  });

  it('skips a student whose e-mail is empty', async () => {
    const { client } = fakeClient({
      ...connected,
      profiles: { data: { user_id: 'auth-1', email: '' }, error: null },
    });
    await syncLessonCreation(client, lessonData);
    expect(createGoogleCalendarEvent).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalled();
  });

  it.each([
    ['401 from Google', Object.assign(new Error('Invalid Credentials'), { code: 401 })],
    ['a non-Error rejection', 'boom'],
  ])('survives %s: no throw, no event id stored, no e-mail in the log', async (_label, failure) => {
    (createGoogleCalendarEvent as jest.Mock).mockRejectedValue(failure);
    const { client, lessonUpdates } = fakeClient(connected);
    await expect(syncLessonCreation(client, lessonData)).resolves.toEqual({ failed: true });
    expect(lessonUpdates).toEqual([]);
    expect(JSON.stringify((logger.error as jest.Mock).mock.calls)).not.toContain('example.com');
  });

  it('sends the title with emoji and Polish letters unchanged and an empty note as no note', async () => {
    const { client } = fakeClient(connected);
    await syncLessonCreation(client, { ...lessonData, title: 'Żółć 🎸', notes: '' });
    expect(createGoogleCalendarEvent).toHaveBeenCalledWith(
      'auth-1',
      expect.objectContaining({ title: 'Żółć 🎸', notes: undefined, duration_minutes: 45 })
    );
  });

  it('stores the new event id on the lesson', async () => {
    const { client, lessonUpdates } = fakeClient(connected);
    await syncLessonCreation(client, lessonData);
    expect(lessonUpdates).toEqual([{ google_event_id: 'ev-new' }]);
  });
});

describe('syncLessonUpdate: edges', () => {
  it.each([
    ['an empty google_event_id', { ...lessonData, google_event_id: '' }],
    ['a null google_event_id', { ...lessonData, google_event_id: null }],
  ])('does nothing for %s', async (_label, data) => {
    const { client } = fakeClient(connected);
    await syncLessonUpdate(client, data, { title: 'x' });
    expect(updateGoogleCalendarEvent).not.toHaveBeenCalled();
  });

  it('sends no time fields for an update with only a title', async () => {
    const { client } = fakeClient(connected);
    await syncLessonUpdate(client, lessonData, { title: 'Nowy tytuł' });
    expect(updateGoogleCalendarEvent).toHaveBeenCalledWith('auth-1', 'ev-1', {
      title: 'Nowy tytuł',
      notes: undefined,
    });
  });

  it('sends the saved start and length when the length is cleared to null', async () => {
    const { client } = fakeClient(connected);
    await syncLessonUpdate(
      client,
      { ...lessonData, duration_minutes: null },
      { duration_minutes: null }
    );
    expect(updateGoogleCalendarEvent).toHaveBeenCalledWith(
      'auth-1',
      'ev-1',
      expect.objectContaining({ scheduled_at: '2026-03-29T00:30:00Z', duration_minutes: undefined })
    );
  });

  it('swallows a 410 (event already gone at Google) and does not change the input', async () => {
    (updateGoogleCalendarEvent as jest.Mock).mockRejectedValue(
      Object.assign(new Error('Gone'), { code: 410 })
    );
    const { client } = fakeClient(connected);
    const frozen = Object.freeze({ ...lessonData });
    await expect(
      syncLessonUpdate(client, frozen, { scheduled_at: frozen.scheduled_at })
    ).resolves.toEqual({ failed: true });
    expect(logger.error).toHaveBeenCalled();
  });
});

describe('syncLessonDeletion: edges', () => {
  it.each([
    ['the lesson is not found', { lessons: { data: null, error: { message: 'none' } } }],
    [
      'the lesson has no event id',
      { lessons: { data: { google_event_id: null, teacher_id: 't' }, error: null } },
    ],
    ['the lesson lookup throws', { lessons: new Error('network down') }],
  ])('does not call Google when %s', async (_label, tables) => {
    const { client } = fakeClient({ ...connected, ...tables });
    await expect(syncLessonDeletion(client, 'lesson-1')).resolves.toBeUndefined();
    expect(deleteGoogleCalendarEvent).not.toHaveBeenCalled();
  });

  it('swallows a 410 from Google (event already deleted there)', async () => {
    (deleteGoogleCalendarEvent as jest.Mock).mockRejectedValue(
      Object.assign(new Error('Gone'), { code: 410 })
    );
    const { client } = fakeClient({
      ...connected,
      lessons: { data: { google_event_id: 'ev-1', teacher_id: 'teacher-1' }, error: null },
    });
    await expect(syncLessonDeletion(client, 'lesson-1')).resolves.toBeUndefined();
    expect(deleteGoogleCalendarEvent).toHaveBeenCalledWith('auth-1', 'ev-1');
  });
});
