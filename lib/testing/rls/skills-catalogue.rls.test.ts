/**
 * The shared list of skills (`skills`): everybody signed in reads it, only an
 * admin adds, changes or deletes an entry (owner's decision, migration
 * 20261224160000). Teachers rate their students against it, so an entry that
 * stays also keeps every student's assessment.
 *
 * A refused UPDATE or DELETE is not an error, it matches no row: each case reads
 * the stored rows back with the service role instead of trusting the answer.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

const TAG = `rls-skills-list-${rlsRunId()}-${Date.now().toString(36)}`;
const CALLERS = ['teacher A', 'teacher B', 'the student', 'an anonymous caller'] as const;
const entry = (label: string) => ({ name: `${TAG} ${label}`, category: 'Technique' });

describeIfRls('shared skills list: who may change it', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let clients: Record<(typeof CALLERS)[number], SupabaseClient>;

  /** A new entry with both students rated against it; each case gets its own. */
  const seedRated = async (label: string): Promise<string> => {
    const id = await seedRow(fx.service, 'skills', entry(label));
    for (const [student, status] of [
      [fx.studentA1, 'mastered'],
      [fx.studentB1, 'developing'],
    ] as const) {
      const mark = { student_id: student.id, skill_id: id, status };
      await seedRow(fx.service, 'student_skills', mark);
    }
    return id;
  };

  /** This run's entries, and the assessments of one of them, as stored. */
  const stored = async (skillId: string) => {
    const skills = await fx.service
      .from('skills')
      .select('name, category')
      .like('name', `${TAG}%`)
      .order('name');
    const marks = await fx.service
      .from('student_skills')
      .select('student_id, status')
      .eq('skill_id', skillId);
    if (skills.error || marks.error) throw new Error('reading the stored rows failed');
    const byStudent = Object.fromEntries(marks.data.map((m) => [m.student_id, m.status]));
    return { skills: skills.data, marks: byStudent };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', TAG);
    const env = readRlsEnv()!;
    clients = {
      'teacher A': fx.teacherA.client,
      'teacher B': fx.teacherB.client,
      'the student': fx.studentA1.client,
      'an anonymous caller': createClient(env.supabaseUrl, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    };
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const skills = await fx.service.from('skills').delete().like('name', `${TAG}%`);
    const account = admin ? await fx.service.auth.admin.deleteUser(admin.userId) : null;
    await fx.cleanup();
    const error = skills.error ?? account?.error;
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  }, 90_000);

  it.each(CALLERS)('%s cannot add, change or delete an entry; assessments stay', async (who) => {
    const client = clients[who];
    const id = await seedRated(`seed for ${who}`);
    const before = await stored(id);
    expect(before.marks).toEqual({
      [fx.studentA1.id]: 'mastered',
      [fx.studentB1.id]: 'developing',
    });

    const added = await client.from('skills').insert(entry(`added by ${who}`));
    await client.from('skills').update({ category: 'changed' }).eq('id', id);
    await client.from('skills').delete().eq('id', id);

    expect(added.error?.code).toBe('42501');
    expect(await stored(id)).toEqual(before);
  });

  it('every signed-in person reads the list, an anonymous caller does not', async () => {
    const id = await seedRated('to read');
    const read = async (client: SupabaseClient) =>
      (await client.from('skills').select('name').eq('id', id)).data ?? [];

    for (const who of ['teacher A', 'teacher B', 'the student'] as const) {
      expect([who, await read(clients[who])]).toEqual([who, [{ name: `${TAG} to read` }]]);
    }
    expect(await read(clients['an anonymous caller'])).toEqual([]);
  });

  it('an admin adds, changes and deletes an entry', async () => {
    const added = await admin.client.from('skills').insert(entry('by admin')).select('id').single();
    expect(added.error).toBeNull();
    const id = added.data!.id;
    const mine = async () =>
      (await stored(id)).skills.filter((skill) => skill.name === `${TAG} by admin`);

    await admin.client.from('skills').update({ category: 'Rhythm' }).eq('id', id);
    expect(await mine()).toEqual([{ name: `${TAG} by admin`, category: 'Rhythm' }]);
    await admin.client.from('skills').delete().eq('id', id);
    expect(await mine()).toEqual([]);
  });
});
