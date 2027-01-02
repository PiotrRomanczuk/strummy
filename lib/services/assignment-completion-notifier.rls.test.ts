/**
 * "A student finished an assignment": sent to the teacher at once, or left to
 * the queue when the teacher's preference could not be read. The student and
 * the collaboration are real rows; only the sending is replaced, because an
 * unreadable preference cannot be produced on a working database.
 *
 * @see lib/services/assignment-completion-notifier.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { notifyTeacherOfCompletion } from './assignment-completion-notifier';

const mockSend = jest.fn();
const mockQueue = jest.fn();
jest.mock('@/lib/services/notification-service', () => ({
  sendNotification: (...args: unknown[]) => mockSend(...args),
  queueNotification: (...args: unknown[]) => mockQueue(...args),
}));

describeIfRls('assignment completion notice', () => {
  let fx: TwoTeacherFixture;

  const complete = () =>
    notifyTeacherOfCompletion({
      id: fx.lessonA.id, // only passed on, never looked up
      title: 'Scales',
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
    });

  beforeAll(async () => {
    actAsAnonymous(); // points the app's own clients at this stack
    fx = await seedTwoTeachers();
  }, 60_000);

  beforeEach(() => jest.clearAllMocks());

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('goes out at once and is not queued', async () => {
    mockSend.mockResolvedValue({ success: true });
    await complete();
    expect(mockSend).toHaveBeenCalledWith(
      expect.objectContaining({ recipientUserId: fx.teacherA.id, alwaysInApp: true })
    );
    expect(mockQueue).not.toHaveBeenCalled();
  });

  it("is queued when the teacher's preference could not be read", async () => {
    mockSend.mockResolvedValue({ success: false, errorCode: 'preference_unreadable' });
    await complete();
    expect(mockSend).toHaveBeenCalledTimes(1);
    expect(mockQueue).toHaveBeenCalledWith(mockSend.mock.calls[0][0]);
  });
});
