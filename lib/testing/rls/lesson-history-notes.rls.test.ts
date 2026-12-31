/**
 * Lesson notes are saved while they are typed: one sitting is one history row,
 * and it does not push the other changes out of the list on the lesson page.
 *
 * @see supabase/migrations/20261231230010_lesson_history_merges_note_edits.sql
 */
import { getLessonHistory } from '@/lib/services/lesson-detail-queries';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  signInAs,
  updateRow,
  type TwoTeacherFixture,
} from './index';

describeIfRls('lesson_history: notes typed in one sitting', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let adminClient: TwoTeacherFixture['service'];
  let lessonId: string;

  const save = async (client: TwoTeacherFixture['service'], values: Record<string, unknown>) => {
    const { error } = await client.from('lessons').update(values).eq('id', lessonId);
    if (error) throw new Error(error.message);
  };
  const type = (notes: string) => save(fx.teacherA.client, { notes });
  /** Newest first: kind of change, notes before → after. */
  const history = async () =>
    (await getLessonHistory(lessonId)).map((row) => [
      row.changeType,
      row.previousData?.notes ?? null,
      row.newData?.notes ?? null,
    ]);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `history-${Date.now()}`);
    adminClient = await signInAs(admin.email, admin.password);
  }, 60_000);

  // The lessons and their history go with the accounts.
  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  beforeEach(async () => {
    lessonId = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'Historia',
      scheduled_at: '2030-05-20T16:00:00.000Z',
    });
    await actAs(fx.teacherA);
  });

  it('keeps one row with the text before and after, next to the earlier changes', async () => {
    await save(fx.teacherA.client, { scheduled_at: '2030-05-21T16:00:00.000Z' });
    for (let pause = 1; pause <= 12; pause++) await type('Barre '.repeat(pause));

    expect(await history()).toEqual([
      ['updated', null, 'Barre '.repeat(12)],
      ['rescheduled', null, null],
      ['created', null, null],
    ]);
  });

  it('starts a new row after another change, another person or a long break', async () => {
    await type('a');
    await save(fx.teacherA.client, { title: 'Nowy tytuł' });
    await type('b');
    await save(adminClient, { notes: 'c' });
    expect((await history()).slice(0, 4)).toEqual([
      ['updated', 'b', 'c'],
      ['updated', 'a', 'b'],
      ['updated', 'a', 'a'],
      ['updated', null, 'a'],
    ]);

    const [last] = await getLessonHistory(lessonId);
    const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
    const { error } = await fx.service
      .from('lesson_history')
      .update({ changed_at: hourAgo })
      .eq('lesson_id', lessonId);
    expect(error).toBeNull();
    await save(adminClient, { notes: 'd' });
    const rows = await getLessonHistory(lessonId);
    expect(rows).toHaveLength(6);
    expect(rows[0].id).not.toBe(last.id);
    expect(rows[0].newData?.notes).toBe('d');
  });

  it('keeps notes saved together with another field as a change of their own', async () => {
    await type('a');
    await save(fx.teacherA.client, { notes: 'b', title: 'Inny' });
    await updateRow(fx.service, 'lessons', lessonId, { duration_minutes: 45 });
    expect(await history()).toHaveLength(4);
  });
});
