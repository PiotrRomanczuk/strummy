/**
 * Create/update assignment server-action tests.
 *
 * Mirrors app/actions/__tests__/assignment-checklist.test.ts. Verifies role
 * guards, teacher-id ownership rules, Zod validation (driven with real
 * schemas), payload normalization (dates, null coalescing), Supabase error
 * handling, and best-effort student notification.
 *
 * @see app/actions/assignment-edit.ts
 */

import {
  createAssignmentAction,
  updateAssignmentAction,
  type AssignmentFormValues,
} from '../assignment-edit';

const mockGetUserWithRolesSSR = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockGetUserWithRolesSSR(),
}));

const mockInsertSingle = jest.fn();
const mockUpdateSingle = jest.fn();
/** The row an action reads first: the stored checklist (update) or the lesson (create). */
const mockStoredRow = jest.fn();
const mockInsert = jest.fn();
const mockUpdate = jest.fn();
/** `teacher_teaches_student` on the caller's client. */
const mockRpc = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      rpc: (name: string, args: unknown) => mockRpc(name, args),
      from: () => ({
        insert: (payload: unknown) => {
          mockInsert(payload);
          return { select: () => ({ single: () => mockInsertSingle() }) };
        },
        select: () => ({
          eq: () => ({ is: () => ({ maybeSingle: () => mockStoredRow() }) }),
        }),
        update: (payload: unknown) => {
          mockUpdate(payload);
          return {
            eq: () => ({ is: () => ({ select: () => ({ single: () => mockUpdateSingle() }) }) }),
          };
        },
      }),
    })
  ),
}));

const mockQueueNotification = jest.fn();
jest.mock('@/lib/services/notification-service', () => ({
  queueNotification: (payload: unknown) => mockQueueNotification(payload),
}));

const mockRevalidatePath = jest.fn();
jest.mock('next/cache', () => ({ revalidatePath: (p: string) => mockRevalidatePath(p) }));

const mockLogError = jest.fn();
// createLogger runs at the module's import time — resolve the spy lazily so
// jest.mock hoisting doesn't hit the const in its temporal dead zone.
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    error: (...args: unknown[]) => mockLogError(...args),
    warn: jest.fn(),
    info: jest.fn(),
  }),
  logger: { error: jest.fn(), warn: jest.fn(), info: jest.fn() },
}));

// Deliberately DIFFERENT ids — see lesson-edit.test.ts. teacher_id is a
// profiles.id; using the auth id here is the bug this guards.
const TEACHER_AUTH_ID = 'auth-223e4567-e89b-12d3-a456-426614174111';
const TEACHER_ID = '223e4567-e89b-12d3-a456-426614174111';
const OTHER_TEACHER_ID = '333e4567-e89b-12d3-a456-426614174222';
const STUDENT_ID = '123e4567-e89b-12d3-a456-426614174000';
const ASSIGNMENT_ID = '423e4567-e89b-12d3-a456-426614174333';
const SONG_ID = '523e4567-e89b-12d3-a456-426614174444';
const LESSON_ID = '623e4567-e89b-12d3-a456-426614174555';

const asTeacher = {
  user: { id: TEACHER_AUTH_ID },
  profileId: TEACHER_ID,
  isAdmin: false,
  isTeacher: true,
  isStudent: false,
  isDevelopment: false,
};
const asAdmin = { ...asTeacher, isAdmin: true, isTeacher: false };
const asStudent = { ...asTeacher, isTeacher: false, isStudent: true };

const ownLesson = { teacher_id: TEACHER_ID, student_id: STUDENT_ID };

const validValues: AssignmentFormValues = {
  studentId: STUDENT_ID,
  title: 'Practise the C–Am–F–G loop',
};

const insertedRow = {
  id: ASSIGNMENT_ID,
  title: validValues.title,
  due_date: null,
  student_id: STUDENT_ID,
};

describe('createAssignmentAction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUserWithRolesSSR.mockResolvedValue(asTeacher);
    mockInsertSingle.mockResolvedValue({ data: insertedRow, error: null });
    mockQueueNotification.mockResolvedValue(undefined);
    mockRpc.mockResolvedValue({ data: true, error: null });
  });

  it('blocks demo/test accounts', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...asTeacher, isDevelopment: true });
    const result = await createAssignmentAction(validValues);
    expect(result).toHaveProperty('error');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it("refuses another teacher's student before inserting (two teachers)", async () => {
    mockRpc.mockResolvedValue({ data: false, error: null });
    const result = await createAssignmentAction(validValues);
    expect(result).toEqual({ error: 'not_your_student' });
    expect(mockRpc).toHaveBeenCalledWith('teacher_teaches_student', {
      _teacher_id: TEACHER_ID,
      _student_id: STUDENT_ID,
    });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('fails closed when the ownership check errors', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const result = await createAssignmentAction(validValues);
    expect(result).toHaveProperty('error');
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('lets a teacher assign to their own student', async () => {
    expect(await createAssignmentAction(validValues)).toEqual({ assignmentId: ASSIGNMENT_ID });
  });

  it('does not ask an admin', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asAdmin);
    mockRpc.mockResolvedValue({ data: false, error: null });
    expect(await createAssignmentAction(validValues)).toEqual({ assignmentId: ASSIGNMENT_ID });
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated callers', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...asTeacher, user: null });
    expect(await createAssignmentAction(validValues)).toEqual({ error: 'unauthorized' });
  });

  it('rejects students', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    expect(await createAssignmentAction(validValues)).toEqual({
      error: 'forbidden',
    });
  });

  it('rejects a teacher creating for another teacher', async () => {
    const result = await createAssignmentAction({ ...validValues, teacherId: OTHER_TEACHER_ID });
    expect(result).toEqual({ error: 'forbidden' });
  });

  it('allows a teacher passing their own teacherId explicitly', async () => {
    const result = await createAssignmentAction({ ...validValues, teacherId: TEACHER_ID });
    expect(result).toEqual({ assignmentId: ASSIGNMENT_ID });
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ teacher_id: TEACHER_ID }));
  });

  it('lets an admin assign on behalf of another teacher', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asAdmin);
    await createAssignmentAction({ ...validValues, teacherId: OTHER_TEACHER_ID });
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({ teacher_id: OTHER_TEACHER_ID })
    );
  });

  it('defaults teacher_id to the admin themselves when none given', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asAdmin);
    await createAssignmentAction(validValues);
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ teacher_id: TEACHER_ID }));
  });

  it('returns Zod messages for an invalid payload', async () => {
    const result = await createAssignmentAction({ ...validValues, title: '' });
    expect(result).toEqual({ error: 'invalid' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('normalizes optional fields: valid date to ISO, empty strings dropped', async () => {
    mockStoredRow.mockResolvedValue({ data: ownLesson, error: null });
    await createAssignmentAction({
      ...validValues,
      description: 'Slow first',
      dueDate: '2026-08-01',
      songId: SONG_ID,
      lessonId: LESSON_ID,
      checklist: [{ id: 'a', text: 'Bar 1', done: false }],
    });
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        description: 'Slow first',
        due_date: new Date('2026-08-01').toISOString(),
        song_id: SONG_ID,
        lesson_id: LESSON_ID,
        checklist: [{ id: 'a', text: 'Bar 1', done: false }],
      })
    );
  });

  it("puts homework on the teacher's own lesson with that student and refreshes it", async () => {
    mockStoredRow.mockResolvedValue({ data: ownLesson, error: null });
    const result = await createAssignmentAction({ ...validValues, lessonId: LESSON_ID });
    expect(result).toEqual({ assignmentId: ASSIGNMENT_ID });
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/lessons/${LESSON_ID}`);
  });

  it.each([
    ["another teacher's lesson", { ...ownLesson, teacher_id: OTHER_TEACHER_ID }],
    ['a lesson with another student', { ...ownLesson, student_id: SONG_ID }],
    ['a lesson that is gone', null],
  ])('refuses %s and writes nothing', async (_what, row) => {
    mockStoredRow.mockResolvedValue({ data: row, error: null });
    const result = await createAssignmentAction({ ...validValues, lessonId: LESSON_ID });
    expect(result).toEqual({ error: 'lesson_unavailable' });
    expect(mockInsert).not.toHaveBeenCalled();
  });

  it('drops an unparseable due date and empty description/song/lesson', async () => {
    await createAssignmentAction({
      ...validValues,
      description: '',
      dueDate: 'not-a-date',
      songId: '',
      lessonId: '',
    });
    const payload = mockInsert.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.due_date).toBeUndefined();
    expect(payload.description).toBeUndefined();
    expect(payload.song_id).toBeNull();
    expect(payload.lesson_id).toBeNull();
  });

  it('surfaces insert errors and logs them', async () => {
    mockInsertSingle.mockResolvedValue({ data: null, error: { message: 'insert exploded' } });
    expect(await createAssignmentAction(validValues)).toEqual({ error: 'failed' });
    expect(mockLogError).toHaveBeenCalled();
  });

  it('falls back to a generic message when insert returns no row and no error', async () => {
    mockInsertSingle.mockResolvedValue({ data: null, error: null });
    expect(await createAssignmentAction(validValues)).toEqual({
      error: 'failed',
    });
  });

  it('queues an in-app notification with the assignment link', async () => {
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = 'https://strummy.test';
    try {
      await createAssignmentAction(validValues);
      expect(mockQueueNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'assignment_created',
          recipientUserId: STUDENT_ID,
          templateData: expect.objectContaining({
            assignmentLink: `https://strummy.test/dashboard/assignments/${ASSIGNMENT_ID}`,
          }),
        })
      );
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
    }
  });

  it('falls back through NEXT_PUBLIC_API_BASE_URL_REMOTE to empty base URL', async () => {
    const prevAppUrl = process.env.NEXT_PUBLIC_APP_URL;
    const prevRemote = process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE;
    delete process.env.NEXT_PUBLIC_APP_URL;
    delete process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE;
    try {
      await createAssignmentAction(validValues);
      expect(mockQueueNotification).toHaveBeenCalledWith(
        expect.objectContaining({
          templateData: expect.objectContaining({
            assignmentLink: `/dashboard/assignments/${ASSIGNMENT_ID}`,
          }),
        })
      );
    } finally {
      process.env.NEXT_PUBLIC_APP_URL = prevAppUrl;
      process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE = prevRemote;
    }
  });

  it('never fails the action when notification queueing throws', async () => {
    mockQueueNotification.mockRejectedValue(new Error('queue down'));
    expect(await createAssignmentAction(validValues)).toEqual({ assignmentId: ASSIGNMENT_ID });
    expect(mockLogError).toHaveBeenCalled();
  });

  it('revalidates the assignments list on success', async () => {
    await createAssignmentAction(validValues);
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/assignments');
  });
});

describe('updateAssignmentAction', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUserWithRolesSSR.mockResolvedValue(asTeacher);
    mockUpdateSingle.mockResolvedValue({ data: { id: ASSIGNMENT_ID }, error: null });
    mockStoredRow.mockResolvedValue({ data: { checklist: [] }, error: null });
  });

  it('blocks demo/test accounts', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...asTeacher, isDevelopment: true });
    const result = await updateAssignmentAction(ASSIGNMENT_ID, validValues);
    expect(result).toHaveProperty('error');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('rejects unauthenticated callers', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue({ ...asTeacher, user: null });
    expect(await updateAssignmentAction(ASSIGNMENT_ID, validValues)).toEqual({
      error: 'unauthorized',
    });
  });

  it('rejects students', async () => {
    mockGetUserWithRolesSSR.mockResolvedValue(asStudent);
    expect(await updateAssignmentAction(ASSIGNMENT_ID, validValues)).toEqual({
      error: 'forbidden',
    });
  });

  it('nulls cleared optional fields and stamps updated_at', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, {
      ...validValues,
      description: '',
      dueDate: undefined,
      songId: null,
      lessonId: null,
    });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        description: null,
        due_date: null,
        song_id: null,
        updated_at: expect.any(String),
      })
    );
    const payload = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('checklist');
  });

  it('persists a provided valid checklist', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, {
      ...validValues,
      dueDate: '2026-08-01',
      checklist: [{ id: 'a', text: 'Bar 1', done: true }],
    });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        due_date: new Date('2026-08-01').toISOString(),
        checklist: [{ id: 'a', text: 'Bar 1', done: true }],
      })
    );
  });

  it('stores the ticks the database holds, not the ones the form loaded', async () => {
    mockStoredRow.mockResolvedValue({
      data: { checklist: [{ id: 'a', text: 'Old text', done: true }] },
      error: null,
    });
    await updateAssignmentAction(ASSIGNMENT_ID, {
      ...validValues,
      checklist: [
        { id: 'b', text: 'New step', done: false },
        { id: 'a', text: 'Bar 1', done: false },
      ],
    });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        checklist: [
          { id: 'b', text: 'New step', done: false },
          { id: 'a', text: 'Bar 1', done: true },
        ],
      })
    );
  });

  it('saves the submitted list when the stored one is not a readable checklist', async () => {
    mockStoredRow.mockResolvedValue({ data: { checklist: 'broken' }, error: null });
    const checklist = [{ id: 'a', text: 'Bar 1', done: true }];
    await updateAssignmentAction(ASSIGNMENT_ID, { ...validValues, checklist });
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ checklist }));
  });

  it.each([
    ['fails', { data: null, error: { code: '57014', message: 'timeout' } }, 'failed'],
    ['finds no such homework', { data: null, error: null }, 'not_found'],
  ])('writes nothing when reading the stored list %s', async (_what, answer, error) => {
    mockStoredRow.mockResolvedValue(answer);
    const checklist = [{ id: 'a', text: 'Bar 1', done: false }];
    expect(await updateAssignmentAction(ASSIGNMENT_ID, { ...validValues, checklist })).toEqual({
      error,
    });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('rejects a malformed checklist', async () => {
    const badChecklist = [{ id: 'a', text: '', done: false }];
    expect(
      await updateAssignmentAction(ASSIGNMENT_ID, { ...validValues, checklist: badChecklist })
    ).toEqual({ error: 'invalid' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  // The three fields the chord-drill work (ASG-4) and the wave-2 form added.
  // Each is only written when the caller supplies it, so that an update of one
  // field cannot silently wipe a drill or a practice target set elsewhere.
  it('persists a chord drill, de-duplicating and dropping unknown voicings', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, {
      ...validValues,
      chordDrillChordIds: ['C-open', 'C-open', 'not-a-real-voicing', 'G-open'],
    });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ chord_drill: { chord_ids: ['C-open', 'G-open'] } })
    );
  });

  it('clears the drill to null when no supplied voicing is real', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, {
      ...validValues,
      chordDrillChordIds: ['nope', 'also-nope'],
    });
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ chord_drill: null }));
  });

  it('clears the drill to null when an empty list is supplied', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, { ...validValues, chordDrillChordIds: [] });
    expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({ chord_drill: null }));
  });

  it('persists the daily practice target and submission type when given', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, {
      ...validValues,
      dailyTargetMinutes: 20,
      submissionType: 'audio',
    });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ daily_target_minutes: 20, submission_type: 'audio' })
    );
  });

  it('omits drill, target and submission type entirely when not supplied', async () => {
    await updateAssignmentAction(ASSIGNMENT_ID, validValues);
    const payload = mockUpdate.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).not.toHaveProperty('chord_drill');
    expect(payload).not.toHaveProperty('daily_target_minutes');
    expect(payload).not.toHaveProperty('submission_type');
  });

  it.each([
    ['nothing (the edit form has no lesson field)', undefined],
    ['an id', LESSON_ID],
    ['null', null],
  ])('never touches the lesson link when the caller sends %s', async (_what, lessonId) => {
    await updateAssignmentAction(ASSIGNMENT_ID, { ...validValues, lessonId });
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('lesson_id');
  });

  it('maps PGRST116 to a not-found error', async () => {
    mockUpdateSingle.mockResolvedValue({
      data: null,
      error: { code: 'PGRST116', message: 'no rows' },
    });
    expect(await updateAssignmentAction(ASSIGNMENT_ID, validValues)).toEqual({
      error: 'not_found',
    });
  });

  it('surfaces other update errors and logs them', async () => {
    mockUpdateSingle.mockResolvedValue({ data: null, error: { message: 'update exploded' } });
    expect(await updateAssignmentAction(ASSIGNMENT_ID, validValues)).toEqual({
      error: 'failed',
    });
    expect(mockLogError).toHaveBeenCalled();
  });

  it('falls back to a generic message when update returns no row and no error', async () => {
    mockUpdateSingle.mockResolvedValue({ data: null, error: null });
    expect(await updateAssignmentAction(ASSIGNMENT_ID, validValues)).toEqual({
      error: 'failed',
    });
  });

  it('revalidates list and detail on success', async () => {
    expect(await updateAssignmentAction(ASSIGNMENT_ID, validValues)).toEqual({
      assignmentId: ASSIGNMENT_ID,
    });
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/assignments');
    expect(mockRevalidatePath).toHaveBeenCalledWith(`/dashboard/assignments/${ASSIGNMENT_ID}`);
  });
});
