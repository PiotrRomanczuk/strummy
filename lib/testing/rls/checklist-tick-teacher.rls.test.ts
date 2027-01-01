/**
 * Ticking a homework step as the teacher: one step changes and nobody else's
 * tick is lost. `toggle_checklist_item` runs with the caller's own rights, so
 * the policies of `assignments` decide who gets through: the owning teacher and
 * an admin do; a student has `student_toggle_checklist_item` instead.
 *
 * @see app/actions/assignment-checklist.ts
 * @see supabase/migrations/20261224151900_toggle_checklist_item.sql
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { toggleChecklistItemAction } from '@/app/actions/assignment-checklist';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

const RPC = 'toggle_checklist_item';
const EXERCISE = '123e4567-e89b-42d3-a456-426614174000';
const steps = (count: number) =>
  Array.from({ length: count }, (_, i) => ({ id: `s${i}`, text: `Krok ${i}`, done: false }));

describeIfRls('teacher ticks a homework step', () => {
  let fx: TwoTeacherFixture;
  let admin: { client: SupabaseClient; userId: string } | undefined;

  const homework = (checklist: object[], extra: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS tick',
      checklist,
      ...extra,
    });
  const stored = async (id: string) => {
    const { data } = await fx.service.from('assignments').select('checklist').eq('id', id).single();
    return (data as { checklist: { id: string; done: boolean }[] }).checklist;
  };
  const tick = (client: SupabaseClient, id: string, itemId: string, done = true) =>
    client.rpc(RPC, { p_assignment_id: id, p_item_id: itemId, p_done: done });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `tick-${Date.now().toString(36)}`);
    // Fixture users are demo accounts by default, which the action's guard blocks.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
  }, 60_000);

  // The homework belongs to the fixture accounts and goes with them.
  afterAll(async () => {
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  });

  it('keeps every tick when several are saved at the same moment', async () => {
    const list = steps(10);
    const id = await homework(list);
    await actAs(fx.teacherA);
    const results = await Promise.all(
      list.map((step) => toggleChecklistItemAction(id, step.id, true))
    );
    expect(results).toEqual(list.map(() => ({ success: true })));
    expect(await stored(id)).toEqual(list.map((step) => ({ ...step, done: true })));
  });

  it("keeps the student's ticks and the teacher's when both tick at once", async () => {
    const list = steps(20);
    const id = await homework(list);
    const results = await Promise.all(
      list.map((step, i) =>
        i % 2 === 0
          ? tick(fx.teacherA.client, id, step.id)
          : fx.studentA1.client.rpc('student_toggle_checklist_item', {
              p_assignment_id: id,
              p_item_id: step.id,
              p_done: true,
            })
      )
    );
    expect(results.map((r) => r.error)).toEqual(list.map(() => null));
    expect(await stored(id)).toEqual(list.map((step) => ({ ...step, done: true })));
  });

  it.each([
    ['the owning teacher', () => fx.teacherA.client],
    ['an admin', () => admin!.client],
  ])('%s ticks and unticks one step; the rest of the list stays as it was', async (_who, who) => {
    const [first, second] = steps(2);
    const linked = { ...second, song_id: EXERCISE };
    const id = await homework([first, linked]);

    expect((await tick(who(), id, linked.id)).error).toBeNull();
    expect(await stored(id)).toEqual([first, { ...linked, done: true }]);
    expect((await tick(who(), id, linked.id, false)).error).toBeNull();
    expect(await stored(id)).toEqual([first, linked]);
  });

  it.each([
    ['the student', () => fx.studentA1.client],
    ['another student', () => fx.studentB1.client],
    ['another teacher', () => fx.teacherB.client],
  ])('%s is refused and the list stays as it was', async (_who, who) => {
    const list = steps(2);
    const id = await homework(list);
    expect(await tick(who(), id, 's0')).toMatchObject({ status: 404, error: { code: 'PT404' } });
    expect(await stored(id)).toEqual(list);
  });

  it('an anonymous caller may not run it', async () => {
    const env = readRlsEnv()!;
    const anonymous = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const id = await homework(steps(1));
    expect((await tick(anonymous, id, 's0')).error?.code).toBe('42501');
  });

  it.each([
    ['a step that is not on the list', steps(2), {}, 'gone'],
    ['homework without steps', [], {}, 's0'],
    ['deleted homework', steps(2), { deleted_at: '2026-01-01T00:00:00Z' }, 's0'],
  ])('refuses %s', async (_what, list, extra, itemId) => {
    const id = await homework(list, extra);
    expect(await tick(fx.teacherA.client, id, itemId)).toMatchObject({
      status: 404,
      error: { code: 'PT404' },
    });
    expect(await stored(id)).toEqual(list);
  });
});
