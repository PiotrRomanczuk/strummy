/** createAssignmentAction: the link in the student's notice, and a notice that cannot be queued. */
import { createAssignmentAction } from './assignment-edit';
import { ASSIGNMENT_ID, asTeacher, STUDENT_ID, validValues } from './assignment-edit.fixture';

const mockCaller = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockCaller() }));
const mockInsert = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    rpc: async () => ({ data: true, error: null }),
    from: () => ({ insert: () => ({ select: () => ({ single: async () => mockInsert() }) }) }),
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

describe('createAssignmentAction — the notice to the student', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockCaller.mockResolvedValue(asTeacher);
    mockInsert.mockReturnValue({
      data: { id: ASSIGNMENT_ID, title: validValues.title, due_date: null, student_id: STUDENT_ID },
      error: null,
    });
    mockQueueNotification.mockResolvedValue(undefined);
  });

  it.each([
    [
      'the app address',
      'https://app.example.test',
      'https://api.example.test',
      'https://app.example.test',
    ],
    ['the API address without it', '', 'https://api.example.test', 'https://api.example.test'],
    ['a relative link when neither is set', undefined, undefined, ''],
  ])('links the notice to the homework with %s', async (_what, app, api, host) => {
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NEXT_PUBLIC_APP_URL: app,
      NEXT_PUBLIC_API_BASE_URL_REMOTE: api,
    });
    await createAssignmentAction(validValues);
    const { recipientUserId, templateData } = mockQueueNotification.mock.calls[0][0];
    expect(recipientUserId).toBe(STUDENT_ID);
    expect(templateData.assignmentLink).toBe(`${host}/dashboard/assignments/${ASSIGNMENT_ID}`);
  });

  it('still succeeds, and logs it, when the notification cannot be queued', async () => {
    mockQueueNotification.mockRejectedValue(new Error('queue down'));
    expect(await createAssignmentAction(validValues)).toEqual({ assignmentId: ASSIGNMENT_ID });
    expect(mockLogError).toHaveBeenCalled();
    expect(mockRevalidatePath).toHaveBeenCalledWith('/dashboard/assignments');
  });
});
