/** createAssignmentAction: what it writes and answers. Access: .rls.test.ts; the notice: .notice.test.ts. */
import { createAssignmentAction } from './assignment-edit';
import {
  asAdmin,
  ASSIGNMENT_ID,
  asTeacher,
  LESSON_ID,
  OTHER_TEACHER_ID,
  SONG_ID,
  STUDENT_ID,
  TEACHER_ID,
  validValues,
} from './assignment-edit.fixture';

const mockCaller = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockCaller() }));

const mockInsert = jest.fn();
/** `teacher_teaches_student` on the caller's client. */
const mockRpc = jest.fn();
const mockLesson = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: () => mockRpc(),
    from: () => ({
      insert: (row: unknown) => ({ select: () => ({ single: async () => mockInsert(row) }) }),
      select: () => ({ eq: () => ({ is: () => ({ maybeSingle: async () => mockLesson() }) }) }),
    }),
  }),
}));

const mockQueueNotification = jest.fn();
jest.mock('@/lib/services/notification-service', () => ({
  queueNotification: (payload: unknown) => mockQueueNotification(payload),
}));
const mockRevalidatePath = jest.fn();
jest.mock('next/cache', () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockLogError(...args), warn: jest.fn() }),
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

const CREATED = { assignmentId: ASSIGNMENT_ID };
const written = () => mockInsert.mock.calls[0][0] as Record<string, unknown>;
const lessonWith = (student_id: string, teacher_id = TEACHER_ID) => ({
  data: { teacher_id, student_id },
  error: null,
});

describe('createAssignmentAction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCaller.mockResolvedValue(asTeacher);
    mockRpc.mockResolvedValue({ data: true, error: null });
    mockInsert.mockReturnValue({
      data: { id: ASSIGNMENT_ID, student_id: STUDENT_ID },
      error: null,
    });
  });

  it('blocks demo accounts', async () => {
    mockCaller.mockResolvedValue({ ...asTeacher, isDevelopment: true });
    expect(await createAssignmentAction(validValues)).toEqual({ error: 'demo_blocked' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('fails closed when the ownership check errors', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    expect(await createAssignmentAction(validValues)).toEqual({ error: 'not_your_student' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it.each([
    ['name no teacher', undefined],
    ['name themselves', TEACHER_ID],
  ])("writes the teacher's profile id when they %s", async (_who, teacherId) => {
    expect(await createAssignmentAction({ ...validValues, teacherId })).toEqual(CREATED);
    expect(written().teacher_id).toBe(TEACHER_ID);
  });

  it('refuses a teacher who names another teacher', async () => {
    const values = { ...validValues, teacherId: OTHER_TEACHER_ID };
    expect(await createAssignmentAction(values)).toEqual({ error: 'forbidden' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it.each([
    ['for the teacher they name', OTHER_TEACHER_ID, OTHER_TEACHER_ID],
    ['for themselves when they name none', undefined, TEACHER_ID],
  ])('lets an admin assign to any student, %s', async (_who, teacherId, expected) => {
    mockCaller.mockResolvedValue(asAdmin);
    mockRpc.mockResolvedValue({ data: false, error: null });
    expect(await createAssignmentAction({ ...validValues, teacherId })).toEqual(CREATED);
    expect(written().teacher_id).toBe(expected);
  });

  it('refuses an invalid payload', async () => {
    const result = await createAssignmentAction({ ...validValues, title: '' });
    expect(result).toEqual({ error: 'invalid' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('writes the optional fields, the due date as ISO', async () => {
    mockLesson.mockReturnValue(lessonWith(STUDENT_ID));
    const checklist = [{ id: 'a', text: 'Bar 1', done: false }];
    await createAssignmentAction({
      ...validValues,
      description: 'Slow first',
      dueDate: '2026-08-01',
      songId: SONG_ID,
      lessonId: LESSON_ID,
      checklist,
    });
    expect(written()).toMatchObject({
      description: 'Slow first',
      due_date: '2026-08-01T00:00:00.000Z',
      song_id: SONG_ID,
      lesson_id: LESSON_ID,
      checklist,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/lessons/${LESSON_ID}`);
  });

  it('drops an unparseable due date and empty fields', async () => {
    const empty = { description: '', dueDate: 'not-a-date', songId: '', lessonId: '' };
    await createAssignmentAction({ ...validValues, ...empty });
    expect(written().due_date).toBeUndefined();
    expect(written().description).toBeUndefined();
    expect(written()).toMatchObject({ song_id: null, lesson_id: null });
  });

  it.each([
    ["the teacher's own lesson with another student", lessonWith(SONG_ID)],
    ["another teacher's lesson with the same student", lessonWith(STUDENT_ID, OTHER_TEACHER_ID)],
  ])('refuses %s and writes nothing', async (_what, lesson) => {
    mockLesson.mockReturnValue(lesson);
    const result = await createAssignmentAction({ ...validValues, lessonId: LESSON_ID });
    expect(result).toEqual({ error: 'lesson_unavailable' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it.each([
    ['fails', { message: 'insert exploded' }],
    ['returns no row', null],
  ])('answers "failed" and logs it when the insert %s', async (_what, error) => {
    mockInsert.mockReturnValue({ data: null, error });
    expect(await createAssignmentAction(validValues)).toEqual({ error: 'failed' });
    expect(mockLogError).toHaveBeenCalled();
    expect(mockQueueNotification).not.toHaveBeenCalled();
  });
});
