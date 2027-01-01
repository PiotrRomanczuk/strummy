/**
 * mayAttachToEntity: an admin anywhere; a teacher only where the student is
 * theirs; an entity that cannot be read is refused.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '@/types/database.types';
import { canEditLesson, loadLessonParties } from '@/lib/access/lesson-access';
import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { mayAttachToEntity } from './drive-file-entity-access';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/logger', () => ({ createLogger: () => ({ error: jest.fn() }) }));
jest.mock('@/lib/access/lesson-access', () => ({
  canEditLesson: jest.fn(),
  loadLessonParties: jest.fn(),
}));
jest.mock('@/lib/access/teacher-student-check', () => ({ canActOnStudent: jest.fn() }));

type Row = { data: { student_id: string | null } | null; error: { code: string } | null };

function db(assignment: Row = { data: null, error: null }) {
  const chain = {
    select: () => chain,
    eq: () => chain,
    is: () => chain,
    maybeSingle: () => Promise.resolve(assignment),
  };
  return { from: jest.fn(() => chain) } as unknown as SupabaseClient<Database>;
}

const teacher = { profileId: 'teacher', isAdmin: false, isTeacher: true };
const admin = { profileId: 'admin', isAdmin: true, isTeacher: false };

beforeEach(() => {
  jest.resetAllMocks();
});

describe('mayAttachToEntity', () => {
  it('lets an admin attach anywhere without looking anything up', async () => {
    const client = db();

    expect(await mayAttachToEntity(client, admin, 'lesson', 'l1')).toBe(true);
    expect(loadLessonParties).not.toHaveBeenCalled();
    expect(client.from).not.toHaveBeenCalled();
  });

  it('refuses a lesson that cannot be read', async () => {
    jest.mocked(loadLessonParties).mockResolvedValue(null);

    expect(await mayAttachToEntity(db(), teacher, 'lesson', 'l1')).toBe(false);
  });

  it("allows the lesson's own teacher", async () => {
    jest.mocked(loadLessonParties).mockResolvedValue({ studentId: 's1' } as never);
    jest.mocked(canEditLesson).mockReturnValue(true as never);

    expect(await mayAttachToEntity(db(), teacher, 'lesson', 'l1')).toBe(true);
  });

  it.each([true, false])(
    'falls back to "teaches the student" for a lesson that is not theirs (%s)',
    async (teaches) => {
      jest.mocked(loadLessonParties).mockResolvedValue({ studentId: 's1' } as never);
      jest.mocked(canEditLesson).mockReturnValue(false as never);
      jest.mocked(canActOnStudent).mockResolvedValue(teaches);

      expect(await mayAttachToEntity(db(), teacher, 'lesson', 'l1')).toBe(teaches);
      expect(canActOnStudent).toHaveBeenCalledWith(
        expect.anything(),
        { profileId: 'teacher', isAdmin: false },
        's1'
      );
    }
  );

  it.each([true, false])('asks who teaches the student of an assignment (%s)', async (teaches) => {
    jest.mocked(canActOnStudent).mockResolvedValue(teaches);
    const client = db({ data: { student_id: 's2' }, error: null });

    expect(await mayAttachToEntity(client, teacher, 'assignment', 'a1')).toBe(teaches);
    expect(client.from).toHaveBeenCalledWith('assignments');
  });

  it.each([
    ['is missing', { data: null, error: null }],
    ['has no student', { data: { student_id: null }, error: null }],
    ['cannot be read', { data: null, error: { code: '42501' } }],
  ])('refuses an assignment that %s', async (_case, row) => {
    expect(await mayAttachToEntity(db(row), teacher, 'assignment', 'a1')).toBe(false);
    expect(canActOnStudent).not.toHaveBeenCalled();
  });

  it('lets any teacher attach to a song', async () => {
    expect(await mayAttachToEntity(db(), teacher, 'song', 'x')).toBe(true);
  });

  it.each([true, false])(
    'asks who teaches the student for a profile file (%s)',
    async (teaches) => {
      jest.mocked(canActOnStudent).mockResolvedValue(teaches);

      expect(await mayAttachToEntity(db(), teacher, 'profile', 's3')).toBe(teaches);
      expect(canActOnStudent).toHaveBeenCalledWith(expect.anything(), expect.anything(), 's3');
    }
  );

  it('refuses an entity type it does not know', async () => {
    expect(await mayAttachToEntity(db(), teacher, 'invoice', 'x')).toBe(false);
  });
});
