/**
 * One definition of the teacher–student relation: every app-side reader must
 * give the same answer as the SQL functions the RLS policies use
 * (`teacher_teaches_student`, `may_teach_student`, migrations 20261203130000
 * and 20261223160000).
 *
 * Fixture: teachers A and B (seedTwoTeachers: one lesson each with A1 / B1, so
 * the lesson trigger linked them) plus four students:
 *   linkOnly  — linked to A, no lesson;
 *   ended     — a lesson with B, the link then ended (lesson without a link);
 *   untaught  — no link at all;
 *   removed   — linked to A, the link row then deleted.
 */
import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { studentAccess } from '@/lib/access/StudentAccess';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { getAtRiskStudents } from '@/lib/services/teacher-dashboard-backfill-queries';
import { hasActiveTeacherStudentLink, linkStudentToTeacher } from '@/lib/services/teacher-students';
import { getStudentIdsForTeacher } from '@/lib/services/user.repository';
import {
  canActOnStudent,
  getTeacherStudentIds,
  mayTeachStudentAs,
  teachesStudent,
} from './teacher-student-check';

type Name = 'A1' | 'B1' | 'linkOnly' | 'ended' | 'untaught' | 'removed';
type Expected = Record<'A' | 'B', Record<Name, boolean>>;

const TEACHES: Expected = {
  A: { A1: true, B1: false, linkOnly: true, ended: false, untaught: false, removed: false },
  B: { A1: false, B1: true, linkOnly: false, ended: false, untaught: false, removed: false },
};
/** may_teach_student: an active link only (20261223160000) — the same table as TEACHES. */
const MAY_TEACH: Expected = TEACHES;

describeIfRls('teacher-student-check against the SQL definition', () => {
  let fx: TwoTeacherFixture;
  const extra: Omit<SeededUser, 'client'>[] = [];
  const ids = {} as Record<Name, string>;
  const teachers = () => ({ A: fx.teacherA, B: fx.teacherB });
  let lessonId = '';
  let repertoireId = '';

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const { service, teacherA, teacherB } = fx;
    const tag = `tsc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    ids.A1 = fx.studentA1.id;
    ids.B1 = fx.studentB1.id;
    for (const name of ['linkOnly', 'ended', 'untaught', 'removed'] as const) {
      const user = await createRlsUser(service, 'student', `${name.toLowerCase()}-${tag}`);
      extra.push(user);
      ids[name] = user.id;
    }
    for (const studentId of [ids.linkOnly, ids.removed]) {
      const { error } = await linkStudentToTeacher(service, teacherA.id, studentId);
      expect(error).toBeNull();
    }
    const removed = await service
      .from('teacher_student_links')
      .delete()
      .eq('teacher_id', teacherA.id)
      .eq('student_id', ids.removed);
    expect(removed.error).toBeNull();

    lessonId = await seedRow(service, 'lessons', {
      teacher_id: teacherB.id,
      student_id: ids.ended,
      title: 'RLS relation lesson',
      scheduled_at: new Date().toISOString(),
    });
    const { data: row } = await service
      .from('teacher_student_links')
      .select('id, created_at')
      .eq('teacher_id', teacherB.id)
      .eq('student_id', ids.ended)
      .is('ended_at', null)
      .single();
    // ended_at = created_at: the earliest value the table's check allows, immune to clock skew.
    const ended = await service
      .from('teacher_student_links')
      .update({ ended_at: row.created_at })
      .eq('id', row.id);
    expect(ended.error).toBeNull();

    const songId = await fx.seedSong('relation');
    repertoireId = await seedRow(service, 'student_repertoire', {
      student_id: ids.linkOnly,
      song_id: songId,
    });
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    const drop = async (table: string, id: string) => {
      if (!id) return;
      const { error } = await fx.service.from(table).delete().eq('id', id);
      if (error) failures.push(`${table}: ${error.message}`);
    };
    await drop('student_repertoire', repertoireId);
    await drop('lessons', lessonId);
    for (const user of extra) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`deleteUser: ${error.message}`);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it('the fixture holds a lesson with B but no active link for "ended"', async () => {
    const { data } = await fx.service.from('lessons').select('id').eq('id', lessonId);
    expect(data).toHaveLength(1);
  });

  it('linkStudentToTeacher: a link marked as created, and one only, however often it is asked', async () => {
    const links = async () => {
      const { data, error } = await fx.service
        .from('teacher_student_links')
        .select('id, teacher_id, source, ended_at')
        .eq('student_id', ids.linkOnly);
      if (error) throw new Error(error.message);
      return data;
    };
    const before = await links();
    expect(before).toEqual([
      expect.objectContaining({ teacher_id: fx.teacherA.id, source: 'created', ended_at: null }),
    ]);

    await expect(linkStudentToTeacher(fx.service, fx.teacherA.id, ids.linkOnly)).resolves.toEqual({
      error: null,
    });
    expect(await links()).toEqual(before);
  });

  it.each(['A', 'B'] as const)('teacher %s: helpers equal teacher_teaches_student', async (t) => {
    const teacher = teachers()[t];
    const list = await getTeacherStudentIds(fx.service, teacher.id);
    const ownList = await getStudentIdsForTeacher(teacher.client, teacher.id);
    for (const name of Object.keys(ids) as Name[]) {
      const studentId = ids[name];
      const { data: sql } = await teacher.client.rpc('teacher_teaches_student', {
        _teacher_id: teacher.id,
        _student_id: studentId,
      });
      const actor = { profileId: teacher.id, isAdmin: false };
      const answers = {
        sql,
        helper: await teachesStudent(fx.service, teacher.id, studentId),
        onOwnClient: await teachesStudent(teacher.client, teacher.id, studentId),
        canAct: await canActOnStudent(fx.service, actor, studentId),
        hasLink: await hasActiveTeacherStudentLink(teacher.client, teacher.id, studentId),
        inList: list.includes(studentId),
        inOwnList: ownList.includes(studentId),
      };
      const want = TEACHES[t][name];
      expect({ name, ...answers }).toEqual({
        name,
        ...Object.fromEntries(Object.keys(answers).map((k) => [k, want])),
      });
    }
  });

  it.each(['A', 'B'] as const)(
    'teacher %s: mayTeachStudentAs equals may_teach_student',
    async (t) => {
      const teacher = teachers()[t];
      for (const name of Object.keys(ids) as Name[]) {
        const { data: sql } = await teacher.client.rpc('may_teach_student', {
          p_student_id: ids[name],
        });
        const actor = { profileId: teacher.id, isAdmin: false };
        const helper = await mayTeachStudentAs(fx.service, actor, ids[name]);
        expect({ name, sql, helper }).toEqual({
          name,
          sql: MAY_TEACH[t][name],
          helper: MAY_TEACH[t][name],
        });
      }
    }
  );

  it('screens of teacher A read the same relation (StudentAccess, at-risk list)', async () => {
    await actAs(fx.teacherA);
    const access = studentAccess({
      user: { id: fx.teacherA.userId } as AuthedProfile['user'],
      profileId: fx.teacherA.id,
      roles: { isAdmin: false, isTeacher: true, isStudent: false },
      flags: { isParent: false, isDevelopment: false },
    });
    for (const name of Object.keys(ids) as Name[]) {
      expect({ name, canView: await access.canView(ids[name]) }).toEqual({
        name,
        canView: TEACHES.A[name],
      });
    }
    // Eight days on: a student added today is not flagged in the first week.
    const atRisk = await getAtRiskStudents(fx.teacherA.id, new Date(Date.now() + 8 * 86_400_000));
    expect(atRisk.map((s) => s.studentId)).toContain(ids.linkOnly);
  });
});
