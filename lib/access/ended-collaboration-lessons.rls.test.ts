/**
 * Lesson edits after a collaboration ended (migration 20261223160000, owner
 * decision 2026-12-23): without an active teacher–student link the teacher may
 * only soft-delete their old lessons with that student. With an active link the
 * teacher edits as before. Admins are unaffected, and an admin restoring a
 * lesson does not reopen the collaboration.
 *
 * Fixture: seedTwoTeachers (A teaches A1, B teaches B1) plus `former` (A's
 * collaboration ended, with old lessons of A's) and `untaught` (no link ever).
 * Each test writes only rows recorded here for cleanup.
 */
import { createClient } from '@supabase/supabase-js';
import {
  createRlsUser,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

type Student = Omit<SeededUser, 'client'>;
type LessonRow = Record<string, unknown>;

const anonClient = () => {
  const env = readRlsEnv();
  if (!env) throw new Error('RLS test env not available');
  return createClient(env.supabaseUrl, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

const COLUMNS = 'teacher_id, student_id, scheduled_at, status, notes, deleted_at';
const DELETED_AT = '2029-01-01T00:00:00+00:00';

describeIfRls('lesson edits after a collaboration ended', () => {
  let fx: TwoTeacherFixture;
  const users: Student[] = [];
  const lessonIds: string[] = [];
  const tag = `end-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let former: SeededUser;
  let untaught: Student;
  const ids = { old: '', deleted: '', drop: '', adminDeleted: '', active: '' };

  const insertLesson = async (teacherId: string, studentId: string, extra: object = {}) => {
    const { data, error } = await fx.service
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        title: `RLS ended ${tag}`,
        scheduled_at: '2030-08-01T10:00:00Z',
        ...extra,
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    lessonIds.push(data?.id ?? '');
    return data?.id ?? '';
  };
  const readLesson = async (id: string): Promise<LessonRow> => {
    const { data, error } = await fx.service.from('lessons').select(COLUMNS).eq('id', id).single();
    expect(error).toBeNull();
    return data ?? {};
  };
  const updateAsA = (id: string, patch: object) =>
    fx.teacherA.client.from('lessons').update(patch).eq('id', id).select('id');
  const activeLinks = async (teacherId: string, studentId: string) => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .select('source')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .is('ended_at', null);
    expect(error).toBeNull();
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    former = await createSignedInRlsUser(fx.service, 'student', `former-${tag}`);
    untaught = await createRlsUser(fx.service, 'student', `untaught-${tag}`);
    users.push(former, untaught);
    // Server code (service role) starts the collaboration through the first lesson.
    ids.old = await insertLesson(fx.teacherA.id, former.id, { notes: 'przed końcem' });
    ids.drop = await insertLesson(fx.teacherA.id, former.id);
    ids.deleted = await insertLesson(fx.teacherA.id, former.id, { deleted_at: DELETED_AT });
    ids.adminDeleted = await insertLesson(fx.teacherA.id, former.id, { deleted_at: DELETED_AT });
    ids.active = await insertLesson(fx.teacherA.id, fx.studentA1.id);
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', former.id)
      .is('ended_at', null);
    expect(error).toBeNull();
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    const { error } = await fx.service.from('lessons').delete().in('id', lessonIds);
    if (error) failures.push(`lessons: ${error.message}`);
    for (const user of users) {
      const result = await fx.service.auth.admin.deleteUser(user.userId);
      if (result.error) failures.push(`deleteUser: ${result.error.message}`);
    }
    await fx.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it.each([
    ['restore a soft-deleted lesson', () => ids.deleted, { deleted_at: null }],
    ['reschedule it', () => ids.old, { scheduled_at: '2030-09-01T10:00:00Z' }],
    ['change its status', () => ids.old, { status: 'COMPLETED' }],
    ['edit its notes', () => ids.old, { notes: 'po zakończeniu' }],
    ['re-send its teacher and student', () => ids.old, { teacher_id: '', student_id: '' }],
    [
      'soft-delete it and edit notes at once',
      () => ids.old,
      { deleted_at: DELETED_AT, notes: 'x' },
    ],
    ['edit an already deleted lesson', () => ids.deleted, { notes: 'po usunięciu' }],
  ])('the former teacher cannot %s; the row stays as it was', async (_case, id, patch) => {
    const pair = { teacher_id: fx.teacherA.id, student_id: former.id };
    const body = 'teacher_id' in patch ? pair : patch;
    const before = await readLesson(id());
    const { error } = await updateAsA(id(), body);
    expect(error?.code).toBe('42501');
    expect(await readLesson(id())).toEqual(before);
    expect(await activeLinks(fx.teacherA.id, former.id)).toHaveLength(0);
  });

  it('the former teacher may soft-delete an old lesson, and no link appears', async () => {
    const { data, error } = await updateAsA(ids.drop, { deleted_at: DELETED_AT });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect((await readLesson(ids.drop)).deleted_at).toBe(DELETED_AT);
    expect(await activeLinks(fx.teacherA.id, former.id)).toHaveLength(0);
  });

  it('with an active link the teacher still reschedules, completes, annotates, deletes and restores', async () => {
    for (const patch of [
      { scheduled_at: '2030-09-02T10:00:00Z' },
      { status: 'COMPLETED' },
      { notes: 'aktywna współpraca' },
      { deleted_at: DELETED_AT },
      { deleted_at: null },
    ]) {
      const { data, error } = await updateAsA(ids.active, patch);
      expect({ patch, error }).toEqual({ patch, error: null });
      expect(data).toHaveLength(1);
    }
    expect(await readLesson(ids.active)).toMatchObject({
      status: 'COMPLETED',
      notes: 'aktywna współpraca',
      deleted_at: null,
    });
  });

  it('a teacher cannot hand an own lesson to another teacher, and B gets no link', async () => {
    const { error } = await updateAsA(ids.active, { teacher_id: fx.teacherB.id });
    expect(error?.code).toBe('42501');
    expect((await readLesson(ids.active)).teacher_id).toBe(fx.teacherA.id);
    expect(await activeLinks(fx.teacherB.id, fx.studentA1.id)).toHaveLength(0);
  });

  it.each([
    ['a student with no link', () => untaught.id],
    ['a former student', () => former.id],
  ])('a teacher cannot record song progress for %s', async (_case, studentId) => {
    const songId = await fx.seedSong(`progress-${tag}`);
    const { data, error } = await fx.teacherA.client
      .from('student_song_progress')
      .insert({ student_id: studentId(), song_id: songId, tempo_percent: 80 })
      .select('id');
    expect(error?.code).toBe('42501');
    expect(data).toBeNull();
    const { count } = await fx.service
      .from('student_song_progress')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', studentId());
    expect(count).toBe(0);
  });

  it.each([
    ['the student of an active lesson', () => fx.studentA1.client, () => ids.active],
    ['the former student', () => former.client, () => ids.old],
    ['an anonymous visitor', () => anonClient(), () => ids.active],
  ])('%s cannot update a lesson; the row stays as it was', async (_who, client, id) => {
    const before = await readLesson(id());
    const { data, error } = await client()
      .from('lessons')
      .update({ notes: 'nie moje', status: 'CANCELLED' })
      .eq('id', id())
      .select('id');
    // Refused or filtered out by RLS: either way no row comes back changed.
    expect(error === null ? data : []).toEqual([]);
    expect(await readLesson(id())).toEqual(before);
  });

  it('an admin restores a lesson of an ended collaboration, and the link stays ended', async () => {
    const admin = await createSignedInRlsUser(fx.service, 'admin', `end-admin-${tag}`);
    users.push(admin);
    const { data, error } = await admin.client
      .from('lessons')
      .update({ deleted_at: null })
      .eq('id', ids.adminDeleted)
      .select('id');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(await activeLinks(fx.teacherA.id, former.id)).toHaveLength(0);
  });
});
