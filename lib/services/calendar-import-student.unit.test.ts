import { resolveImportStudent, type ImportTeacher } from './calendar-import-student';

/**
 * The real attendee match, the real relation check (`mayTeachStudentAs`) and
 * the real new-student link, over an in-memory `profiles` table and the two
 * database functions they call. Only the shadow insert is replaced.
 */

const mockCreateShadow = jest.fn();
jest.mock('@/lib/services/import-utils', () => ({
  createShadowStudent: (...args: unknown[]) => mockCreateShadow(...args),
}));
jest.mock('@/lib/logger', () => {
  const log = { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
  return { logger: log, createLogger: () => log };
});
const mockLog = jest.requireMock('@/lib/logger').logger as Record<string, jest.Mock>;

type Profile = { id: string; email: string; is_student?: boolean; is_parent?: boolean };
type Rpc = { name: string; args: Record<string, unknown> };

const TEACHER_A: ImportTeacher = { profileId: 'teacher-a', email: 'a@studio.test', isAdmin: false };
const ADMIN: ImportTeacher = { profileId: 'admin-1', email: 'admin@studio.test', isAdmin: true };

const PROFILES: Profile[] = [
  { id: 'own', email: 'own@example.com', is_student: true },
  { id: 'theirs', email: 'theirs@example.com', is_student: true },
  { id: 'former', email: 'former@example.com', is_student: true },
  { id: 'unlinked', email: 'unlinked@example.com', is_student: true },
];
/** Active links only: B teaches `theirs`; A's collaboration with `former` ended. */
const ACTIVE = new Set(['teacher-a:own', 'teacher-b:theirs']);

function fakeAdmin(opts: { linkError?: string; rpcError?: string } = {}) {
  const rpcs: Rpc[] = [];
  const deletes: string[] = [];
  const from = () => {
    let emails: unknown[] = [];
    let isDelete = false;
    const query: Record<string, unknown> = {};
    query.select = () => query;
    query.in = (_column: string, values: unknown[]) => ((emails = values), query);
    query.delete = () => ((isDelete = true), query);
    query.eq = (_column: string, value: string) => (isDelete && deletes.push(value), query);
    query.is = () => query;
    query.then = (resolve: (result: unknown) => void) =>
      resolve({
        data: isDelete
          ? null
          : PROFILES.filter((p) => emails.includes(p.email)).map((p) => ({
              id: p.id,
              is_student: p.is_student ?? false,
              is_parent: p.is_parent ?? false,
            })),
        error: null,
      });
    return query;
  };
  const rpc = async (name: string, args: Record<string, unknown>) => {
    rpcs.push({ name, args });
    if (name === 'ensure_teacher_student_link') {
      return { data: null, error: opts.linkError ? { message: opts.linkError } : null };
    }
    if (opts.rpcError) return { data: null, error: { message: opts.rpcError } };
    return { data: ACTIVE.has(`${args._teacher_id}:${args._student_id}`), error: null };
  };
  return { client: { from, rpc } as never, rpcs, deletes };
}

const guest = (email: string) => [{ email: TEACHER_A.email, self: true }, { email }];
const links = (rpcs: Rpc[]) => rpcs.filter((r) => r.name === 'ensure_teacher_student_link');

beforeEach(() => {
  jest.clearAllMocks();
  mockCreateShadow.mockResolvedValue({ success: true, profileId: 'new-shadow' });
});

describe('resolveImportStudent: a teacher', () => {
  it('imports an own active student and starts no link', async () => {
    const admin = fakeAdmin();
    await expect(
      resolveImportStudent(admin.client, TEACHER_A, guest('own@example.com'))
    ).resolves.toEqual({ ok: true, studentId: 'own', via: 'student' });
    expect(links(admin.rpcs)).toEqual([]);
  });

  it.each([
    ["another teacher's student", 'theirs@example.com'],
    ['a former student', 'former@example.com'],
    ['a student nobody teaches', 'unlinked@example.com'],
  ])('skips an event with %s, links nothing and logs no address', async (_case, email) => {
    const admin = fakeAdmin();
    await expect(resolveImportStudent(admin.client, TEACHER_A, guest(email))).resolves.toEqual({
      ok: false,
      reason: 'not_your_student',
    });
    expect(links(admin.rpcs)).toEqual([]);
    expect(mockCreateShadow).not.toHaveBeenCalled();
    expect(JSON.stringify(mockLog.info.mock.calls)).not.toContain('@');
  });

  it('creates a shadow for an unknown address and links it to the teacher first', async () => {
    const admin = fakeAdmin();
    await expect(
      resolveImportStudent(admin.client, TEACHER_A, guest('new@example.com'))
    ).resolves.toEqual({ ok: true, studentId: 'new-shadow', via: 'created' });
    expect(links(admin.rpcs)).toEqual([
      {
        name: 'ensure_teacher_student_link',
        args: { p_teacher_id: 'teacher-a', p_student_id: 'new-shadow', p_source: 'created' },
      },
    ]);
  });

  it('rolls the new shadow back and reports a failure when it cannot be linked', async () => {
    const admin = fakeAdmin({ linkError: 'boom' });
    await expect(
      resolveImportStudent(admin.client, TEACHER_A, guest('new@example.com'))
    ).resolves.toEqual({
      ok: false,
      reason: 'lookup_failed',
      error: 'Could not link the new student',
    });
    expect(admin.deletes).toContain('new-shadow');
  });

  it('fails closed when the relation lookup errors', async () => {
    const admin = fakeAdmin({ rpcError: 'timeout' });
    await expect(
      resolveImportStudent(admin.client, TEACHER_A, guest('own@example.com'))
    ).resolves.toEqual({ ok: false, reason: 'not_your_student' });
  });

  it('passes on why an event has no student, without asking about the relation', async () => {
    const admin = fakeAdmin();
    await expect(
      resolveImportStudent(admin.client, TEACHER_A, [{ email: TEACHER_A.email, self: true }])
    ).resolves.toEqual({ ok: false, reason: 'no_attendee' });
    expect(admin.rpcs).toEqual([]);
  });

  it.each([
    ['refuses', 'unlinked', { ok: false, reason: 'not_your_student' }],
    ['keeps', 'own', { ok: true, studentId: 'own', via: 'student' }],
  ])('%s a hand-picked student by the same rule', async (_verb, studentId, expected) => {
    const admin = fakeAdmin();
    await expect(resolveImportStudent(admin.client, TEACHER_A, [], studentId)).resolves.toEqual(
      expected
    );
  });
});

describe('resolveImportStudent: an admin', () => {
  it.each(['theirs@example.com', 'unlinked@example.com'])(
    'imports any student (%s); the lesson itself starts the link',
    async (email) => {
      const admin = fakeAdmin();
      const result = await resolveImportStudent(admin.client, ADMIN, guest(email));
      expect(result).toMatchObject({ ok: true, via: 'student' });
      expect(admin.rpcs).toEqual([]);
    }
  );

  it('creates a shadow for an unknown address without linking it first', async () => {
    const admin = fakeAdmin();
    await expect(
      resolveImportStudent(admin.client, ADMIN, guest('new@example.com'))
    ).resolves.toEqual({ ok: true, studentId: 'new-shadow', via: 'created' });
    expect(admin.rpcs).toEqual([]);
  });
});
