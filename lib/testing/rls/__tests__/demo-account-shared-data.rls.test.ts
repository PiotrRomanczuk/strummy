/**
 * The public demo accounts read the shared data but do not change it, and only
 * an admin writes the skills catalogue (migration 20261224160000).
 *
 * The demo login is public, so what its session may write is settled in the
 * database. Pinned here, with the anon key and real sessions:
 *  - a demo teacher cannot add, change or delete a shared song or skill, also
 *    not through the SECURITY DEFINER delete function;
 *  - a demo teacher rates a demo student and gives them a course, but not a
 *    real one, and reads only the demo cohort's people;
 *  - a demo account does not change its own role or demo mark;
 *  - an ordinary teacher keeps their song writes, and no longer changes the
 *    skills catalogue; an admin does.
 *
 * The demo teacher is made here, with an address in the demo domain: the
 * other fixtures carry is_development too, but are not demo accounts.
 */
import {
  createRlsUser,
  describeIfRls,
  RLS_TEST_PASSWORD,
  rlsUserMetadata,
  seedTwoTeachers,
  signInAs,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

type Client = Awaited<ReturnType<typeof signInAs>>;

const REFUSED = '42501';
/** The guard's own sentence: a policy's refusal has the same code. */
const DEMO_REFUSED = /not available on test accounts/;

describeIfRls('demo accounts and the shared data', () => {
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let fx: TwoTeacherFixture;
  let demo: Client;
  let demoId: string;
  let admin: Client;
  const userIds: string[] = [];
  const skillIds: string[] = [];
  const songIds: string[] = [];
  const courseIds: string[] = [];

  const row = async (table: string, id: string) => {
    const { data, error } = await fx.service.from(table).select('*').eq('id', id).maybeSingle();
    if (error) throw new Error(`${table}: ${error.message}`);
    return data as Record<string, unknown> | null;
  };
  const seedRow = async (table: string, values: Record<string, unknown>) => {
    const { data, error } = await fx.service.from(table).insert(values).select('id').single();
    if (error) throw new Error(`seed ${table}: ${error.message}`);
    return data.id as string;
  };
  const assess = (client: Client, studentId: string) =>
    client
      .from('student_skills')
      .insert({ student_id: studentId, skill_id: skillIds[0], status: 'developing' });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const email = `rls-demo-${tag}@strummy.app`;
    const created = await fx.service.auth.admin.createUser({
      email,
      password: RLS_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: rlsUserMetadata(),
    });
    if (created.error) throw new Error(`demo teacher: ${created.error.message}`);
    userIds.push(created.data.user.id);
    const { data: profile, error } = await fx.service
      .from('profiles')
      .update({ is_teacher: true, is_student: false, is_development: true })
      .eq('user_id', created.data.user.id)
      .select('id')
      .single();
    if (error) throw new Error(`demo profile: ${error.message}`);
    demoId = profile.id;
    // Both are the demo teacher's students: what refuses is the guard, not "my student".
    for (const student of [fx.studentA1, fx.studentB1]) {
      await seedRow('lessons', {
        teacher_id: profile.id,
        student_id: student.id,
        title: `RLS demo lesson ${tag}`,
        scheduled_at: new Date().toISOString(),
      });
    }
    demo = await signInAs(email, RLS_TEST_PASSWORD);

    const adminUser = await createRlsUser(fx.service, 'admin', `demo-shared-${tag}`);
    userIds.push(adminUser.userId);
    admin = await signInAs(adminUser.email, adminUser.password);

    // A1 is a real student, B1 stays in the demo cohort.
    const real = await fx.service
      .from('profiles')
      .update({ is_development: false })
      .eq('id', fx.studentA1.id);
    if (real.error) throw new Error(`real student: ${real.error.message}`);
    skillIds.push(await seedRow('skills', { name: `RLS skill ${tag}`, category: 'technique' }));
    songIds.push(
      await seedRow('songs', { title: `RLS song ${tag}`, author: 'RLS', created_by: demoId })
    );
    courseIds.push(
      await seedRow('theoretical_courses', {
        title: `RLS course ${tag}`,
        created_by: demoId,
      })
    );
    for (const student of [fx.studentA1, fx.studentB1]) {
      const own = { student_id: student.id, song_id: songIds[0] };
      await seedRow('student_repertoire', own);
      await seedRow('practice_sessions', { ...own, duration_minutes: 10 });
    }
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    // By the token as well: a write that should have been refused leaves a row too.
    for (const [table, column, ids] of [
      ['skills', 'name', skillIds],
      ['songs', 'title', songIds],
      ['theoretical_courses', 'title', courseIds],
    ] as const) {
      const byToken = await fx.service.from(table).delete().like(column, `RLS %${tag}`);
      const byId = await fx.service.from(table).delete().in('id', ids);
      for (const { error } of [byToken, byId]) if (error) failed.push(`${table}: ${error.message}`);
    }
    for (const id of userIds) {
      const { error } = await fx.service.auth.admin.deleteUser(id);
      if (error) failed.push(`user: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('a demo teacher reads the shared song and skill', async () => {
    const song = await demo.from('songs').select('id').eq('id', songIds[0]);
    const skill = await demo.from('skills').select('id').eq('id', skillIds[0]);
    expect([song.data?.length, skill.data?.length]).toEqual([1, 1]);
  });

  // The song is the demo teacher's own: what refuses is the guard, not "not your song".
  it('a demo teacher cannot add, change or delete a song, also their own', async () => {
    const insert = await demo.from('songs').insert({ title: `RLS demo ${tag}`, author: 'RLS' });
    expect(insert.error?.message).toMatch(DEMO_REFUSED);
    const update = await demo.from('songs').update({ title: 'changed' }).eq('id', songIds[0]);
    expect(update.error?.message).toMatch(DEMO_REFUSED);
    await demo.from('songs').delete().eq('id', songIds[0]);
    const { data: me } = await demo.auth.getUser();
    const cascade = await demo.rpc('soft_delete_song_with_cascade', {
      song_uuid: songIds[0],
      user_uuid: me.user?.id,
    });
    expect(cascade.error).not.toBeNull();
    expect(await row('songs', songIds[0])).toMatchObject({
      title: `RLS song ${tag}`,
      deleted_at: null,
    });
  });

  it.each(['demo', 'ordinary'])(
    'the %s teacher cannot change the skills catalogue',
    async (who) => {
      const client = who === 'demo' ? demo : fx.teacherA.client;
      const insert = await client
        .from('skills')
        .insert({ name: `RLS skill ${who} ${tag}`, category: 'technique' });
      expect(insert.error?.code).toBe(REFUSED);
      await client.from('skills').update({ name: 'changed' }).eq('id', skillIds[0]);
      await client.from('skills').delete().eq('id', skillIds[0]);
      expect(await row('skills', skillIds[0])).toMatchObject({ name: `RLS skill ${tag}` });
    }
  );

  it('an admin changes the skills catalogue', async () => {
    const { data, error } = await admin
      .from('skills')
      .insert({ name: `RLS skill admin ${tag}`, category: 'technique' })
      .select('id')
      .single();
    expect(error).toBeNull();
    const gone = await admin.from('skills').delete().eq('id', data!.id);
    expect(gone.error).toBeNull();
    expect(await row('skills', data!.id)).toBeNull();
  });

  it('a demo teacher rates a demo student, but not a real one', async () => {
    expect((await assess(demo, fx.studentB1.id)).error).toBeNull();
    const { error } = await assess(demo, fx.studentA1.id);
    expect(error?.message).toMatch(DEMO_REFUSED);
    const { data } = await fx.service
      .from('student_skills')
      .select('id')
      .eq('student_id', fx.studentA1.id);
    expect(data).toEqual([]);
  });

  it('a demo teacher gives a course to a demo student, but not to a real one', async () => {
    const grant = (studentId: string) =>
      demo
        .from('theoretical_course_access')
        .insert({ course_id: courseIds[0], profile_id: studentId, granted_by: demoId });
    expect((await grant(fx.studentB1.id)).error).toBeNull();
    expect((await grant(fx.studentA1.id)).error?.message).toMatch(DEMO_REFUSED);
  });

  // The course is the demo teacher's own: what refuses is the guard, not "not your course".
  it('a demo teacher adds no course and no chapter, also to their own course', async () => {
    const course = await demo
      .from('theoretical_courses')
      .insert({ title: `RLS demo course ${tag}`, created_by: demoId });
    expect(course.error?.message).toMatch(DEMO_REFUSED);
    const chapter = await demo
      .from('theoretical_lessons')
      .insert({ course_id: courseIds[0], title: `RLS demo chapter ${tag}` });
    expect(chapter.error?.message).toMatch(DEMO_REFUSED);
  });

  it('a demo account edits its contact details, not its role or demo mark', async () => {
    const { data: me } = await demo.auth.getUser();
    const edit = (values: Record<string, unknown>) =>
      demo.from('profiles').update(values).eq('user_id', me.user!.id);
    expect((await edit({ phone: '123456789' })).error).toBeNull();
    for (const values of [{ is_development: false }, { is_admin: true }, { is_teacher: false }]) {
      expect((await edit(values)).error?.message).toMatch(DEMO_REFUSED);
    }
  });

  it('a demo teacher finds only the demo cohort among people', async () => {
    const { data: me } = await demo.auth.getUser();
    const { data, error } = await demo.from('profiles').select('id, user_id, is_development');
    expect(error).toBeNull();
    const ids = data!.map((p) => p.id);
    expect(ids).toContain(fx.studentB1.id);
    expect(ids).not.toContain(fx.studentA1.id);
    expect(data!.filter((p) => !p.is_development && p.user_id !== me.user?.id)).toEqual([]);
  });

  it.each(['student_repertoire', 'practice_sessions'])(
    'a demo teacher reads %s of a demo student only',
    async (table) => {
      const both = [fx.studentA1.id, fx.studentB1.id];
      const { data } = await demo.from(table).select('student_id').in('student_id', both);
      expect(data).toEqual([{ student_id: fx.studentB1.id }]);
    }
  );

  it('a role on the profile does not lift the demo limits', async () => {
    const { data: me } = await demo.auth.getUser();
    const setAdmin = (value: boolean) =>
      fx.service.from('profiles').update({ is_admin: value }).eq('user_id', me.user!.id);
    expect((await setAdmin(true)).error).toBeNull();
    try {
      const real = await demo.from('profiles').select('id').eq('id', fx.studentA1.id);
      expect(real.data).toEqual([]);
      const song = await demo.from('songs').update({ title: 'changed' }).eq('id', songIds[0]);
      expect(song.error?.message).toMatch(DEMO_REFUSED);
      const unmark = await demo
        .from('profiles')
        .update({ is_development: false })
        .eq('user_id', me.user!.id);
      expect(unmark.error?.message).toMatch(DEMO_REFUSED);
    } finally {
      expect((await setAdmin(false)).error).toBeNull();
    }
  });

  it('an ordinary teacher still reads their own student', async () => {
    const profile = await fx.teacherA.client
      .from('profiles')
      .select('id')
      .eq('id', fx.studentA1.id);
    const repertoire = await fx.teacherA.client
      .from('student_repertoire')
      .select('student_id')
      .eq('student_id', fx.studentA1.id);
    expect([profile.data?.length, repertoire.data?.length]).toEqual([1, 1]);
  });

  it('an ordinary teacher still edits their song and rates their student', async () => {
    const own = await fx.seedSong(`edited ${tag}`);
    const update = await fx.teacherA.client
      .from('songs')
      .update({ title: `RLS song edited ${tag}` })
      .eq('id', own)
      .select('id');
    expect(update.error).toBeNull();
    expect(update.data).toHaveLength(1);
    expect((await assess(fx.teacherA.client, fx.studentA1.id)).error).toBeNull();
  });
});
