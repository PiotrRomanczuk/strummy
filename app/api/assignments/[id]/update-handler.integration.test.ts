/**
 * What the real-database suite (route.rls.test.ts) cannot stage: a write that
 * lands between the read and the update, a failing database, and the notice a
 * completion sends.
 */
import { createMockAuthContext, createMockQueryBuilder } from '@/lib/testing/integration-helpers';
import { notifyTeacherOfCompletion } from '@/lib/services/assignment-completion-notifier';
import { updateAssignmentHandler } from './update-handler';

jest.mock('@/lib/services/assignment-completion-notifier', () => ({
  notifyTeacherOfCompletion: jest.fn().mockResolvedValue(undefined),
}));

const teacher = createMockAuthContext('teacher');
const student = createMockAuthContext('student');
const ROW = {
  id: 'assignment-1',
  teacher_id: teacher.userId,
  student_id: student.userId,
  lesson_id: null,
  status: 'in_progress',
  title: 'Scales',
};
type RpcAnswer = { data: unknown; error: { code: string } | null };

function update(
  who: typeof teacher,
  body: Record<string, unknown>,
  rpcAnswer: RpcAnswer = { data: true, error: null },
  stored = ROW
) {
  const builder = createMockQueryBuilder(stored);
  const client = { from: jest.fn(() => builder), rpc: jest.fn().mockResolvedValue(rpcAnswer) };
  const run = () =>
    updateAssignmentHandler(client as never, ROW.id, who.userId, who.profileMapped, body, body);
  return { builder, client, run };
}

describe('updateAssignmentHandler', () => {
  it('answers 409 when the status moved after it was read', async () => {
    const { builder, run } = update(teacher, { status: 'cancelled' });
    builder.maybeSingle.mockResolvedValue({ data: null, error: null });
    expect(await run()).toMatchObject({ status: 409 });
    expect(builder.eq).toHaveBeenCalledWith('status', 'in_progress');
  });

  it('tells the teacher when the student completes the homework', async () => {
    const { client, run } = update(student, { status: 'completed' });
    expect(await run()).toMatchObject({ status: 200 });
    expect(client.rpc).toHaveBeenCalledWith('student_update_assignment_status', {
      p_assignment_id: ROW.id,
      p_new_status: 'completed',
    });
    expect(notifyTeacherOfCompletion).toHaveBeenCalledWith(ROW);
  });

  it('tells nobody when it was completed already', async () => {
    const done = { ...ROW, status: 'completed' };
    const { run } = update(student, { status: 'completed' }, undefined, done);
    expect(await run()).toMatchObject({ status: 200 });
    expect(notifyTeacherOfCompletion).not.toHaveBeenCalled();
  });

  it.each([
    ['P0002', 404],
    ['42501', 403],
    ['23514', 400],
    ['57014', 500],
  ])('maps the refusal %s of the student RPC to %i', async (code, status) => {
    const { run } = update(student, { status: 'completed' }, { data: null, error: { code } });
    expect(await run()).toMatchObject({ status, data: null });
    expect(notifyTeacherOfCompletion).not.toHaveBeenCalled();
  });
});
