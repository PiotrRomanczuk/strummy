/**
 * Deleting a lesson or homework in the app archives it: the row stays, with its
 * history. Removing the row for good is reserved for administrators
 * (`lessons_delete_teacher`, `assignments_delete_teacher`).
 */
import '@/tests/helpers/no-log-persist';

import { DELETE as deleteHomework } from '@/app/api/assignments/[id]/route';
import { DELETE as deleteLesson } from '@/app/api/lessons/[id]/route';
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest } from '@/lib/testing/rls/api-request';

type Table = 'lessons' | 'assignments';

describeIfRls(
  'lessons and homework: archived by the app, removed for good only by an admin',
  () => {
    let fx: TwoTeacherFixture;
    let admin: SeededUser;
    const id: Record<Table, string> = { lessons: '', assignments: '' };

    const rowOf = async (table: Table) => {
      const { data, error } = await fx.service
        .from(table)
        .select('id, deleted_at')
        .eq('id', id[table])
        .maybeSingle();
      expect(error).toBeNull();
      return data;
    };

    beforeAll(async () => {
      fx = await seedTwoTeachers();
      admin = await createSignedInRlsUser(fx.service, 'admin', `for-good-${Date.now()}`);
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
    }, 60_000);

    beforeEach(async () => {
      const pair = { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id };
      id.lessons = await seedRow(fx.service, 'lessons', {
        ...pair,
        title: 'RLS for good',
        scheduled_at: '2030-03-04T10:00:00Z',
      });
      id.assignments = await seedRow(fx.service, 'assignments', { ...pair, title: 'RLS for good' });
    });

    afterAll(async () => {
      if (!fx) return;
      if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
      await fx.cleanup();
    });

    it('“delete” in the app archives the teacher’s own lesson and homework', async () => {
      await actAs(fx.teacherA);
      const request = () => apiRequest('/x', { method: 'DELETE' });
      const lesson = await deleteLesson(request(), { params: Promise.resolve({ id: id.lessons }) });
      const homework = await deleteHomework(request(), {
        params: Promise.resolve({ id: id.assignments }),
      });
      expect([lesson.status, homework.status]).toEqual([200, 200]);
      expect(await rowOf('lessons')).toMatchObject({ deleted_at: expect.any(String) });
      expect(await rowOf('assignments')).toMatchObject({ deleted_at: expect.any(String) });
    });

    describe.each<Table>(['lessons', 'assignments'])('%s', (table) => {
      it.each<[string, () => SeededUser]>([
        ['the teacher whose row it is', () => fx.teacherA],
        ['another teacher', () => fx.teacherB],
        ['the student', () => fx.studentA1],
      ])('%s cannot remove the row', async (_who, user) => {
        const { data } = await user().client.from(table).delete().eq('id', id[table]).select('id');
        expect(data ?? []).toEqual([]);
        expect(await rowOf(table)).toEqual({ id: id[table], deleted_at: null });
      });

      it('an admin can', async () => {
        const { data, error } = await admin.client
          .from(table)
          .delete()
          .eq('id', id[table])
          .select('id');
        expect(error).toBeNull();
        expect(data).toEqual([{ id: id[table] }]);
        expect(await rowOf(table)).toBeNull();
      });
    });
  }
);
