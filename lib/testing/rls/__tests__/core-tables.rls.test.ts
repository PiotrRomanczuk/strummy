/**
 * RLS-real coverage for the core tables (spec 11B.3 → MASTER_SPEC §3.1) and the
 * §0.5 `v_teacher_lesson_trends` view.
 *
 * Pattern: seed two isolated tenants (teacher A + student A1, teacher B +
 * student B1) with one row per (teacher, student) pair, then drive real
 * authenticated clients through RLS to prove cross-tenant rows do not leak.
 *
 * ## Running this suite
 * Auto-skips unless an RLS test DB is configured (see `lib/testing/rls/env.ts`).
 * Piotr/CI must set `RLS_TEST_SUPABASE_URL` + `RLS_TEST_SERVICE_ROLE_KEY` +
 * `RLS_TEST_ANON_KEY` to a **Supabase branch** (never production). The view
 * test additionally requires the
 * `20260616000000_security_invoker_teacher_lesson_trends` migration applied to
 * that branch.
 *
 * ## Teacher isolation
 * All four tables are scoped to the teacher's own students: `assignments` by
 * `teacher_id`, `practice_sessions` and `student_repertoire` by an active link
 * (`teacher_teaches_student()`), `profiles` by an active or ended link
 * (`staff_may_read_profile()`, 20261223150000 — the full matrix is in
 * profiles-staff-read.rls.test.ts).
 *
 * ## Identity space
 * Every `fx.<user>.id` below is a PROFILE id (profiles.id) — the correct space
 * for assignments/practice_sessions/student_repertoire FKs, for the profiles
 * PK lookups, and for `v_teacher_lesson_trends.teacher_id` (derived from
 * lessons.teacher_id → profiles.id). NOTE: the LIVE baseline student-own
 * policies on `practice_sessions`/`student_repertoire` still compare
 * `student_id = auth.uid()`; they are being repointed to
 * `current_profile_id()` by a later migration in this effort — the
 * student-own-only tests target that end state.
 */

import {
  describeIfRls,
  seedTwoTeachers,
  seedCoreTables,
  type TwoTeacherFixture,
  type CoreTableRows,
} from '../index';

describeIfRls('core-table RLS — teacher isolation + student-own-only', () => {
  let fx: TwoTeacherFixture;
  let rows: CoreTableRows;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    rows = await seedCoreTables(fx);
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  describe('assignments', () => {
    it('teacher A sees only their own assignment (teacher-isolation)', async () => {
      const { data } = await fx.teacherA.client
        .from('assignments')
        .select('id, teacher_id')
        .in('id', [rows.assignmentA, rows.assignmentB]);
      const ids = (data ?? []).map((r) => r.id);
      expect(ids).toContain(rows.assignmentA);
      expect(ids).not.toContain(rows.assignmentB);
    });

    it('student A1 sees only their own assignment (student-own-only)', async () => {
      const { data } = await fx.studentA1.client
        .from('assignments')
        .select('id')
        .in('id', [rows.assignmentA, rows.assignmentB]);
      const ids = (data ?? []).map((r) => r.id);
      expect(ids).toEqual([rows.assignmentA]);
    });
  });

  describe('profiles', () => {
    it('student A1 sees only their own profile (student-own-only)', async () => {
      const { data } = await fx.studentA1.client
        .from('profiles')
        .select('id')
        .in('id', [fx.studentA1.id, fx.studentB1.id, fx.teacherB.id]);
      const ids = (data ?? []).map((r) => r.id);
      expect(ids).toEqual([fx.studentA1.id]);
    });

    it("teacher A sees their own student, not teacher B's (teacher-isolation)", async () => {
      const { data, error } = await fx.teacherA.client
        .from('profiles')
        .select('id')
        .in('id', [fx.studentA1.id, fx.studentB1.id]);
      expect(error).toBeNull();
      expect(data).toEqual([{ id: fx.studentA1.id }]);
    });
  });

  describe('practice_sessions', () => {
    it('student A1 sees only their own practice session (student-own-only)', async () => {
      const { data } = await fx.studentA1.client
        .from('practice_sessions')
        .select('id')
        .in('id', [rows.practiceA1, rows.practiceB1]);
      const ids = (data ?? []).map((r) => r.id);
      expect(ids).toEqual([rows.practiceA1]);
    });

    it('student A1 CANNOT see student B1 practice session', async () => {
      const { data } = await fx.studentA1.client
        .from('practice_sessions')
        .select('id')
        .eq('id', rows.practiceB1)
        .maybeSingle();
      expect(data).toBeNull();
    });
  });

  describe('student_repertoire', () => {
    it('student A1 sees only their own repertoire row (student-own-only)', async () => {
      const { data } = await fx.studentA1.client
        .from('student_repertoire')
        .select('id')
        .in('id', [rows.repertoireA1, rows.repertoireB1]);
      const ids = (data ?? []).map((r) => r.id);
      expect(ids).toEqual([rows.repertoireA1]);
    });

    it('student A1 CANNOT see student B1 repertoire row', async () => {
      const { data } = await fx.studentA1.client
        .from('student_repertoire')
        .select('id')
        .eq('id', rows.repertoireB1)
        .maybeSingle();
      expect(data).toBeNull();
    });
  });

  describe('v_teacher_lesson_trends (§0.5 security_invoker)', () => {
    it('a student sees at most their OWN teacher, never another tenant (security_invoker)', async () => {
      const { data, error } = await fx.studentA1.client
        .from('v_teacher_lesson_trends')
        .select('teacher_id');
      // security_invoker enforces profiles+lessons RLS with the student's
      // identity. Since profiles_select_own_teacher (20260727140000) a student
      // CAN see their own teacher's profile, so their teacher's row may appear
      // — aggregated only over lessons the student can already read. The
      // invariant is tenant isolation: another teacher must never appear.
      expect(error).toBeNull();
      const teacherIds = new Set((data ?? []).map((r) => r.teacher_id));
      teacherIds.forEach((id) => expect(id).toBe(fx.teacherA.id));
      expect(teacherIds.has(fx.teacherB.id)).toBe(false);
    });

    it('teacher A sees their own teacher_id in the view', async () => {
      // Filter server-side. The unfiltered view emits one row per active
      // teacher profile on the stack (LEFT JOIN — lessons not required), and
      // PostgREST caps responses at db-max-rows: on a dev DB carrying enough
      // fixture cruft, whether THIS run's random-uuid teacher lands inside
      // the returned page is a lottery ordered by p.id. Observed flaking
      // exactly that way on runs 30470930798/30471059702 (2026-07-29).
      const { data, error } = await fx.teacherA.client
        .from('v_teacher_lesson_trends')
        .select('teacher_id')
        .eq('teacher_id', fx.teacherA.id);
      expect(error).toBeNull();
      expect((data ?? []).length).toBeGreaterThan(0);
    });
  });
});
