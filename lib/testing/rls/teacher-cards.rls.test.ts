/**
 * `teacher_cards`: what a student sees of a teacher. Name, e-mail and colour of
 * the teachers of their lessons and current collaborations, nothing else of the
 * profile and nobody else's card.
 */
import '@/tests/helpers/no-log-persist';

import { createClient } from '@supabase/supabase-js';

import {
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

const NOT_ON_A_CARD = [
  'phone',
  'is_admin',
  'deletion_requested_at',
  'failed_login_attempts',
  'locked_until',
];

describeIfRls('teacher cards', () => {
  let fx: TwoTeacherFixture;
  /** Works with teacher A, no lesson yet. */
  let novice: SeededUser;
  let parent: SeededUser;
  let admin: SeededUser;
  let realStudent: SeededUser;

  const cardsFor = async (reader: SeededUser) => {
    const everyone = [fx.teacherA.id, fx.teacherB.id, fx.studentA1.id, fx.studentB1.id];
    const { data, error } = await reader.client
      .from('teacher_cards')
      .select('id')
      .in('id', everyone);
    expect(error).toBeNull();
    return (data ?? []).map((card) => card.id).sort();
  };
  const update = async (table: string, patch: object, match: Record<string, string>) => {
    const { data, error } = await fx.service.from(table).update(patch).match(match).select('id');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = `cards-${Date.now()}`;
    novice = await createSignedInRlsUser(fx.service, 'student', tag);
    parent = await createSignedInRlsUser(fx.service, 'student', `${tag}-parent`, {
      is_student: false,
      is_parent: true,
    });
    admin = await createSignedInRlsUser(fx.service, 'admin', tag);
    realStudent = await createSignedInRlsUser(fx.service, 'student', `${tag}-real`, {
      is_development: false,
    });
    for (const student of [novice, realStudent]) {
      await seedRow(fx.service, 'teacher_student_links', {
        teacher_id: fx.teacherA.id,
        student_id: student.id,
        source: 'manual',
      });
    }
    await update('profiles', { parent_id: parent.id }, { id: fx.studentA1.id });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    for (const user of [novice, parent, admin, realStudent]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx.cleanup();
  });

  it('shows name, e-mail and colour of the own teacher', async () => {
    const { data: profile } = await fx.service
      .from('profiles')
      .select('id, full_name, email, avatar_color')
      .eq('id', fx.teacherA.id)
      .single();
    const { data, error } = await novice.client
      .from('teacher_cards')
      .select('*')
      .eq('id', fx.teacherA.id)
      .single();
    expect(error).toBeNull();
    expect(data).toEqual({ ...(profile as object), is_teaching: true });
  });

  it.each(NOT_ON_A_CARD)('has no %s', async (column) => {
    const { error } = await novice.client.from('teacher_cards').select(column).limit(1);
    expect(error?.code).toBe('42703');
  });

  it('a student sees the teachers they work with or had a lesson from, and themselves', async () => {
    expect(await cardsFor(novice)).toEqual([fx.teacherA.id]);
    expect(await cardsFor(fx.studentA1)).toEqual([fx.teacherA.id, fx.studentA1.id].sort());
    expect(await cardsFor(fx.studentB1)).toEqual([fx.teacherB.id, fx.studentB1.id].sort());
  });

  it('a teacher and a parent see no card of a teacher through somebody else', async () => {
    expect(await cardsFor(fx.teacherA)).toEqual([fx.teacherA.id]);
    expect(await cardsFor(parent)).toEqual([]);
  });

  it('a parent cannot read the profile of the teacher either', async () => {
    const { data, error } = await parent.client
      .from('profiles')
      .select('id')
      .eq('id', fx.teacherA.id);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it('an admin sees every card', async () => {
    expect(await cardsFor(admin)).toHaveLength(4);
  });

  it('an ended collaboration without a lesson no longer counts', async () => {
    const pair = { teacher_id: fx.teacherA.id, student_id: novice.id };
    await update('teacher_student_links', { ended_at: new Date().toISOString() }, pair);
    try {
      expect(await cardsFor(novice)).toEqual([]);
    } finally {
      await update('teacher_student_links', { ended_at: null }, pair);
    }
  });

  it('a past lesson counts after the collaboration ended, until it is deleted', async () => {
    const pair = { teacher_id: fx.teacherA.id, student_id: fx.studentA1.id };
    const now = new Date().toISOString();
    await update('teacher_student_links', { ended_at: now }, pair);
    try {
      expect(await cardsFor(fx.studentA1)).toContain(fx.teacherA.id);
      await update('lessons', { deleted_at: now }, { id: fx.lessonA.id });
      expect(await cardsFor(fx.studentA1)).not.toContain(fx.teacherA.id);
    } finally {
      await update('lessons', { deleted_at: null }, { id: fx.lessonA.id });
      await update('teacher_student_links', { ended_at: null }, pair);
    }
  });

  it('keeps demo teachers away from a real student', async () => {
    expect(await cardsFor(realStudent)).toEqual([]);
  });

  it('is_teaching is false for a deactivated teacher', async () => {
    await update('profiles', { is_active: false }, { id: fx.teacherA.id });
    try {
      const { data: card } = await novice.client
        .from('teacher_cards')
        .select('is_teaching')
        .eq('id', fx.teacherA.id)
        .single();
      expect(card).toEqual({ is_teaching: false });
    } finally {
      await update('profiles', { is_active: true }, { id: fx.teacherA.id });
    }
  });

  it('comes along with a lesson, also for the server reading for an API key', async () => {
    for (const client of [fx.studentA1.client, fx.service]) {
      const { data, error } = await client
        .from('lessons')
        .select('teacher:teacher_cards!lessons_teacher_id_fkey(id)')
        .eq('id', fx.lessonA.id)
        .single();
      expect(error).toBeNull();
      expect(data).toEqual({ teacher: { id: fx.teacherA.id } });
    }
  });

  it('is read-only and closed to a visitor', async () => {
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env unavailable inside describeIfRls');
    const visitor = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const anon = await visitor.from('teacher_cards').select('id').limit(1);
    expect(anon.error?.code).toBe('42501');
    const write = await fx.teacherA.client
      .from('teacher_cards')
      .update({ full_name: 'changed' })
      .eq('id', fx.teacherA.id);
    expect(write.error?.code).toBe('42501');
  });
});
