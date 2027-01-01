/**
 * `lesson_summary_drafts`: the post-lesson message before it is sent. The
 * lesson's teacher and admins read and write it; another teacher of the same
 * student, the student, their parent and a signed-out caller do neither.
 * Migration `lesson_summary_drafts`.
 *
 * A refused UPDATE or DELETE matches no rows instead of failing, so every
 * refusal ends by reading the row back with the service client.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Caller = [who: string, client: () => SupabaseClient];

const DAY_MS = 86_400_000;

describeIfRls('lesson_summary_drafts: who reads and writes them', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let parent: SeededUser;
  let anon: SupabaseClient;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const STAFF: Caller[] = [
    ["the lesson's teacher", () => fx.teacherA.client],
    ['an admin', () => admin.client],
  ];
  const OTHERS: Caller[] = [
    ['another teacher of the student', () => fx.teacherB.client],
    ["the lesson's student", () => fx.studentA1.client],
    ["the student's parent", () => parent.client],
    ['a signed-out caller', () => anon],
  ];

  const drafts = (client: SupabaseClient) => client.from('lesson_summary_drafts');
  const seedDraft = async (lessonId = fx.lessonA.id) => {
    const { error } = await drafts(fx.service).insert({ lesson_id: lessonId, body: 'Szkic' });
    if (error) throw new Error(`seed draft failed: ${error.message}`);
  };
  /** The stored drafts of teacher A's lesson, as texts. */
  const stored = async (lessonId = fx.lessonA.id) => {
    const { data, error } = await drafts(fx.service).select('body').eq('lesson_id', lessonId);
    if (error) throw new Error(`draft read failed: ${error.message}`);
    return data.map((row) => row.body);
  };

  beforeAll(async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    anon = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `drafts-admin-${token}`);
    parent = await createSignedInRlsUser(fx.service, 'student', `drafts-parent-${token}`, {
      is_student: false,
      is_parent: true,
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parent.id });
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherB.id,
      student_id: fx.studentA1.id,
    });
  }, 60_000);

  // Drafts go with the lessons, the lessons with the accounts; the child goes before the parent.
  afterAll(async () => {
    if (!fx) return;
    const failures: string[] = [];
    await fx.cleanup().catch((error: Error) => failures.push(error.message));
    for (const user of [parent, admin]) {
      if (!user) continue;
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failures.push(`${user.email}: ${error.message}`);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  }, 60_000);

  afterEach(async () => {
    const { error } = await drafts(fx.service).delete().eq('lesson_id', fx.lessonA.id);
    if (error) throw new Error(`cleanup drafts failed: ${error.message}`);
  });

  it.each(OTHERS)('%s reads, adds, changes and deletes nothing', async (_who, client) => {
    // First without a row: a second draft of one lesson would fail under any policy.
    const added = await drafts(client()).insert({ lesson_id: fx.lessonA.id, body: 'Cudzy' });
    expect(added.error?.code).toBe('42501');
    expect(await stored()).toEqual([]);

    await seedDraft();
    const mine = (query: PromiseLike<{ data: unknown[] | null; error: { code: string } | null }>) =>
      Promise.resolve(query).then(({ data, error }) => {
        if (error) expect(error.code).toBe('42501');
        expect(data ?? []).toEqual([]);
      });
    const row = { lesson_id: fx.lessonA.id };
    await mine(drafts(client()).select('body').match(row));
    await mine(drafts(client()).update({ body: 'Cudzy' }).match(row).select('body'));
    await mine(drafts(client()).delete().match(row).select('body'));
    expect(await stored()).toEqual(['Szkic']);
  });

  it.each(STAFF)('%s adds, reads, changes and deletes it', async (_who, client) => {
    const row = { lesson_id: fx.lessonA.id };
    expect((await drafts(client()).insert({ ...row, body: 'Szkic' })).error).toBeNull();
    expect((await drafts(client()).select('body').match(row)).data).toEqual([{ body: 'Szkic' }]);
    expect((await drafts(client()).update({ body: 'Drugi' }).match(row)).error).toBeNull();
    expect(await stored()).toEqual(['Drugi']);
    expect((await drafts(client()).delete().match(row)).error).toBeNull();
    expect(await stored()).toEqual([]);
  });

  it("a teacher cannot move their own draft to another teacher's lesson", async () => {
    await seedDraft(fx.lessonB.id);
    const { error } = await drafts(fx.teacherB.client)
      .update({ lesson_id: fx.lessonA.id })
      .eq('lesson_id', fx.lessonB.id);
    expect(error?.code).toBe('42501');
    expect(await stored()).toEqual([]);
    expect(await stored(fx.lessonB.id)).toEqual(['Szkic']);
  });

  it('refuses an empty text', async () => {
    const { error } = await drafts(fx.teacherA.client).insert({
      lesson_id: fx.lessonA.id,
      body: '',
    });
    expect(error?.code).toBe('23514');
  });

  describe("the student's account", () => {
    it('keeps its drafts when an admin changes the address', async () => {
      await seedDraft();
      const { data } = await fx.service
        .from('profiles')
        .select('email')
        .eq('id', fx.studentA1.id)
        .single();
      const { error } = await admin.client
        .from('profiles')
        .update({ email: `rls-moved-${token}@guitarcrm.local` })
        .eq('id', fx.studentA1.id);
      expect(error).toBeNull();
      expect(await stored()).toEqual(['Szkic']);
      await updateRow(fx.service, 'profiles', fx.studentA1.id, { email: data?.email });
    });

    it('takes them with it when it is anonymised', async () => {
      const leaving = await createSignedInRlsUser(fx.service, 'student', `drafts-gone-${token}`, {
        deletion_requested_at: new Date(Date.now() - 40 * DAY_MS).toISOString(),
      });
      const lessonId = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: leaving.id,
        title: 'RLS drafts leaving student',
        scheduled_at: '2026-01-10T10:00:00Z',
      });
      await seedDraft(lessonId);
      await seedDraft();

      const { data, error } = await fx.service.rpc('anonymize_account', {
        p_profile_id: leaving.id,
      });
      expect(error).toBeNull();
      expect(data).toMatchObject({ status: 'anonymized' });

      expect(await stored(lessonId)).toEqual([]);
      expect(await stored()).toEqual(['Szkic']);
      // The anonymised profile is kept by design, so the test removes it itself.
      await fx.service.from('lessons').delete().eq('id', lessonId);
      await fx.service.from('profiles').delete().eq('id', leaving.id);
    });
  });
});
