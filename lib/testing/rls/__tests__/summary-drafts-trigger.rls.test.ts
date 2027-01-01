/**
 * Unsent post-lesson messages go when their student is anonymised: the trigger
 * `tr_profiles_drop_summary_drafts` (20261224160051, recreated in
 * 20270101230000_summary_drafts_trigger_survives_restore.sql).
 *
 * The last test is about the condition of every trigger. `a is distinct from b`
 * on a citext column cannot name its operator, so pg_dump writes it without one
 * and a restored database compares the two as text. The same schema then reads
 * differently in a copy of a database and in the database, and db-parity
 * reports drift between two equal ones. The cast belongs in the migration.
 *
 * Fixture: two teachers with a student and a lesson each, plus one student of
 * teacher A who has no account: an anonymised profile cannot get its address
 * back and only the service role deletes it, so no login hangs off it.
 */
import { anonymizedEmailFor } from '@/lib/auth/account-deletion.constants';

import { querySync, readRlsDbUrl } from '../catalog';
import {
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '../index';

const tag = `drafts-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

describeIfRls('drafts of the post-lesson message when a student changes the address', () => {
  let fx: TwoTeacherFixture;
  let leaver = '';
  let leaverLesson = '';

  const setEmail = async (profileId: string, email: string) => {
    const { error } = await fx.service.from('profiles').update({ email }).eq('id', profileId);
    if (error) throw new Error(`address of ${profileId}: ${error.message}`);
  };
  const lessonsWithDraft = async () => {
    const { data, error } = await fx.service
      .from('lesson_summary_drafts')
      .select('lesson_id')
      .in('lesson_id', [leaverLesson, fx.lessonA.id]);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => row.lesson_id).sort();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    leaver = await seedRow(fx.service, 'profiles', {
      full_name: `RLS leaver ${tag}`,
      email: `${tag}@${RLS_EMAIL_DOMAIN}`,
      is_shadow: true,
      is_student: true,
    });
    leaverLesson = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: leaver,
      title: `Lesson ${tag}`,
      scheduled_at: new Date(Date.now() - 86_400_000).toISOString(),
      status: 'COMPLETED',
    });
    const { error } = await fx.service.from('lesson_summary_drafts').insert([
      { lesson_id: leaverLesson, body: `Draft for the leaver ${tag}` },
      { lesson_id: fx.lessonA.id, body: `Draft for another student ${tag}` },
    ]);
    if (error) throw new Error(`drafts: ${error.message}`);
  }, 60_000);

  // The drafts go with their lessons.
  afterAll(async () => {
    const failures: string[] = [];
    for (const [table, id] of [
      ['lessons', leaverLesson],
      ['profiles', leaver],
    ] as const) {
      if (!id) continue;
      const { error } = await fx.service.from(table).delete().eq('id', id);
      if (error) failures.push(`${table}: ${error.message}`);
    }
    await fx?.cleanup();
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  it('keeps them when the new address is an ordinary one', async () => {
    await setEmail(leaver, `new-${tag}@${RLS_EMAIL_DOMAIN}`);
    expect(await lessonsWithDraft()).toEqual([leaverLesson, fx.lessonA.id].sort());
  });

  it('deletes those of the anonymised student and nobody else’s', async () => {
    await setEmail(leaver, anonymizedEmailFor(leaver));
    expect(await lessonsWithDraft()).toEqual([fx.lessonA.id]);
  });
});

const describeWithDb = readRlsDbUrl() ? describe : describe.skip;

describeWithDb('trigger conditions (needs RLS_TEST_DB_URL)', () => {
  it('compare no citext column without a cast, so a restored copy reads the same', () => {
    const found = querySync<{ trigger: string }>(`
      select distinct c.relname || '.' || t.tgname as trigger
        from pg_depend d
        join pg_operator o on o.oid = d.refobjid
        join pg_trigger t on t.oid = d.objid
        join pg_class c on c.oid = t.tgrelid
       where d.classid = 'pg_trigger'::regclass
         and d.refclassid = 'pg_operator'::regclass
         and 'public.citext'::regtype in (o.oprleft, o.oprright)
       order by 1`);
    expect(found).toEqual([]);
  });
});
