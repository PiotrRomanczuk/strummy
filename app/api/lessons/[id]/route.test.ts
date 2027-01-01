/**
 * /api/lessons/[id]: malformed input and database errors, which a working
 * database does not give on demand. Who reads, changes and deletes whose lesson
 * is proved in route.rls.test.ts.
 */
import { NextRequest } from 'next/server';
import { syncLessonDeletion } from '@/lib/services/calendar-lesson-sync';
import { DELETE, GET, PUT } from './route';

jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: (_request: Request, _options: unknown, handler: (auth: unknown) => unknown) =>
    handler({
      user: { id: 'auth-id' },
      profileId: 'profile-id',
      roles: { isAdmin: true, isTeacher: false, isStudent: false },
      flags: { isParent: false, isDevelopment: false },
    }),
}));

/** What the one query of the request answers. */
const mockAnswer = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const query = {
      select: () => query,
      update: () => query,
      eq: () => query,
      single: () => query,
      maybeSingle: () => query,
      then: (resolve: (answer: unknown) => void) => resolve(mockAnswer()),
    };
    // Not the query itself: awaiting a client that has a `then` would resolve it.
    return { from: () => query };
  },
}));

jest.mock('@/lib/services/calendar-lesson-sync', () => ({
  syncLessonUpdate: jest.fn().mockResolvedValue({ failed: false }),
  syncLessonDeletion: jest.fn().mockResolvedValue(undefined),
}));

const mockLessonEditableBy = jest.fn();
jest.mock('@/lib/access/lesson-access', () => ({
  lessonEditableBy: (...args: unknown[]) => mockLessonEditableBy(...args),
}));

const LESSON_ID = '00000004-0000-4000-a000-000000000004';
const DETAIL = 'internal database detail';

async function call(method: 'GET' | 'PUT' | 'DELETE', body?: object, id = LESSON_ID) {
  const request = new NextRequest('http://localhost:3000/api/lessons/x', {
    method,
    body: body && JSON.stringify(body),
  });
  const response = await { GET, PUT, DELETE }[method](request, { params: Promise.resolve({ id }) });
  return { status: response.status, json: await response.json() };
}

describe('/api/lessons/[id]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLessonEditableBy.mockResolvedValue(true);
  });

  // A malformed id used to reach Postgres and come back as a 500 with its text.
  it.each(['not-a-uuid', 'lessons', '123', "'; drop table lessons; --"])(
    'refuses a malformed id (%s) before querying',
    async (id) => {
      const refused = { status: 400, json: { error: 'Invalid lesson ID' } };
      expect(await call('GET', undefined, id)).toEqual(refused);
      expect(await call('PUT', { title: 'x' }, id)).toEqual(refused);
      expect(await call('DELETE', undefined, id)).toEqual(refused);
      expect(mockAnswer).not.toHaveBeenCalled();
      expect(mockLessonEditableBy).not.toHaveBeenCalled();
    }
  );

  it('GET answers a database error with fixed text', async () => {
    mockAnswer.mockReturnValue({ data: null, error: { message: DETAIL } });
    expect(await call('GET')).toEqual({
      status: 500,
      json: { error: 'An unexpected error occurred' },
    });
  });

  it.each([
    ['no such row', 'PGRST116', 404, 'Lesson not found'],
    [
      'a refused move to another student',
      '42501',
      403,
      'You can only schedule lessons with your own students',
    ],
    ['any other database error', '23503', 500, 'Failed to update lesson'],
  ])('PUT answers %s with fixed text', async (_case, code, status, error) => {
    mockAnswer.mockReturnValue({ data: null, error: { code, message: DETAIL } });
    const body = { student_id: '123e4567-e89b-12d3-a456-426614174111' };
    expect(await call('PUT', body)).toEqual({ status, json: { error } });
  });

  it('PUT refuses an unknown status', async () => {
    const { status, json } = await call('PUT', { status: 'INVALID_STATUS' });
    expect(status).toBe(400);
    expect(json.error).toContain('Validation error');
    expect(mockAnswer).not.toHaveBeenCalled();
  });

  it("DELETE leaves the calendar alone for a lesson that is not the caller's", async () => {
    mockLessonEditableBy.mockResolvedValue(false);
    expect((await call('DELETE')).status).toBe(404);
    expect(syncLessonDeletion).not.toHaveBeenCalled();
    expect(mockLessonEditableBy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ isAdmin: true, profileId: 'profile-id' }),
      LESSON_ID
    );
  });

  it('DELETE answers 404 when no row was updated, not a false success', async () => {
    mockAnswer.mockReturnValue({ data: [], error: null });
    expect(await call('DELETE')).toEqual({ status: 404, json: { error: 'Lesson not found' } });
  });

  it('DELETE answers 500 when the database refuses', async () => {
    mockAnswer.mockReturnValue({ data: null, error: { message: DETAIL } });
    const { status, json } = await call('DELETE');
    expect(status).toBe(500);
    expect(json).not.toHaveProperty('success');
  });
});
