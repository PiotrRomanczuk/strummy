/**
 * What the nightly status job does when the database fails it: a real one does
 * not fail on demand, so here each answer is scripted. Which lessons count, who
 * is moved and what is written: student-activity-service.rls.test.ts.
 *
 * @see lib/services/student-activity-service.ts
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import { updateStudentActivityStatus } from '../student-activity-service';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const TIMEOUT = { message: 'statement timeout', code: '57014' };
// Active with no lesson at all: the job wants to archive each of them.
const EMMA = { id: 'stu-1', email: 'emma@example.com', full_name: 'Emma' };
const NOAH = { id: 'stu-2', email: 'noah@example.com', full_name: 'Noah' };

/** A database with the two students and no lessons, that fails where it is told to. */
function failingDatabase(fails: {
  roster?: boolean;
  /** The read of one student's lessons with this status. */
  lessonsOf?: { studentId: string; status: string };
  writeOf?: string;
}) {
  const from = (table: string) => {
    const asked: Record<string, unknown> = {};
    const chain: Record<string, unknown> = {
      eq: (column: string, value: unknown) => {
        asked[column] = value;
        return chain;
      },
      in: async () =>
        fails.roster
          ? { data: null, error: TIMEOUT }
          : {
              data: [EMMA, NOAH].map((person) => ({ ...person, student_status: 'active' })),
              error: null,
            },
      maybeSingle: async () => ({
        data: null,
        error:
          table === 'lessons' &&
          asked.student_id === fails.lessonsOf?.studentId &&
          asked.status === fails.lessonsOf?.status
            ? TIMEOUT
            : null,
      }),
    };
    for (const method of ['select', 'is', 'gte', 'order', 'limit']) chain[method] = () => chain;
    return chain;
  };
  const rpc = jest.fn(async (_name: string, args: { p_student_id: string }) =>
    args.p_student_id === fails.writeOf
      ? { data: null, error: TIMEOUT }
      : { data: true, error: null }
  );
  jest.mocked(createAdminClient).mockReturnValue({ from, rpc } as never);
  return { studentsWritten: () => rpc.mock.calls.map(([, args]) => args.p_student_id) };
}

describe('updateStudentActivityStatus when the database fails', () => {
  beforeEach(() => jest.clearAllMocks());

  /** The run that could not deal with Emma and went on to archive Noah. */
  const ONLY_NOAH_ARCHIVED = {
    processed: 2,
    activatedCount: 0,
    deactivatedCount: 1,
    failed: 1,
    activated: [],
    deactivated: [NOAH],
  };

  it('throws when the students cannot be read, instead of reporting an empty run', async () => {
    const { studentsWritten } = failingDatabase({ roster: true });

    await expect(updateStudentActivityStatus()).rejects.toThrow(
      new Error('Failed to fetch students')
    );
    expect(studentsWritten()).toEqual([]);
  });

  it.each([
    ['held', 'COMPLETED'],
    ['booked', 'SCHEDULED'],
  ])(
    'leaves a student whose %s lessons cannot be read, and goes on with the next one',
    async (_what, status) => {
      const { studentsWritten } = failingDatabase({ lessonsOf: { studentId: EMMA.id, status } });

      expect(await updateStudentActivityStatus()).toEqual(ONLY_NOAH_ARCHIVED);
      expect(studentsWritten()).toEqual([NOAH.id]);
      expect(jest.mocked(logger.error).mock.calls).toEqual([
        [`Failed to read lessons of student ${EMMA.id}:`, TIMEOUT],
      ]);
    }
  );

  it('counts a refused write as failed, not as a move, and goes on with the next student', async () => {
    const { studentsWritten } = failingDatabase({ writeOf: EMMA.id });

    expect(await updateStudentActivityStatus()).toEqual(ONLY_NOAH_ARCHIVED);
    expect(studentsWritten()).toEqual([EMMA.id, NOAH.id]);
    expect(jest.mocked(logger.error).mock.calls).toEqual([
      [`Failed to update student ${EMMA.id}:`, TIMEOUT],
    ]);
  });
});
