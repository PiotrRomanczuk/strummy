/**
 * What `student_toggle_checklist_item` accepts as a tick: on or off, for a step
 * that is on the list. Anything else is refused and the list stays as it was.
 *
 * Who may call it is covered in `__tests__/assignment-checklist.rls.test.ts`.
 *
 * @see supabase/migrations/20261224152400_student_tick_on_or_off.sql
 */
import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from './index';

const LIST = [
  { id: 'a', text: 'Intro', done: false },
  { id: 'b', text: 'Refren', done: true },
];

describeIfRls('a student ticks a homework step', () => {
  let fx: TwoTeacherFixture;

  const homework = (checklist: object[] = LIST) =>
    seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: 'RLS tick',
      checklist,
    });
  const stored = async (id: string) => {
    const { data } = await fx.service.from('assignments').select('checklist').eq('id', id).single();
    return (data as { checklist: typeof LIST }).checklist;
  };
  const tick = (id: string, itemId: string, done: boolean | null) =>
    fx.studentA1.client.rpc('student_toggle_checklist_item', {
      p_assignment_id: id,
      p_item_id: itemId,
      p_done: done,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  // The homework belongs to the fixture accounts and goes with them.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it.each([
    ['on', 'a', true],
    ['off', 'b', false],
    ['on again, without a change', 'b', true],
  ])('accepts a step switched %s', async (_what, itemId, done) => {
    const id = await homework();
    expect((await tick(id, itemId, done)).error).toBeNull();
    expect(await stored(id)).toEqual(
      LIST.map((step) => (step.id === itemId ? { ...step, done } : step))
    );
  });

  it('refuses a call without a value and leaves the list as it was', async () => {
    const id = await homework();
    expect((await tick(id, 'a', null)).error?.code).toBe('23514');
    expect(await stored(id)).toEqual(LIST);
  });

  it.each([
    ['a step that is not on the list', LIST, 'gone'],
    ['homework without steps', [], 'a'],
  ])('refuses %s', async (_what, list, itemId) => {
    const id = await homework(list);
    expect(await tick(id, itemId, true)).toMatchObject({ status: 404, error: { code: 'PT404' } });
    expect(await stored(id)).toEqual(list);
  });

  it('keeps every tick when several steps are switched at the same moment', async () => {
    const list = Array.from({ length: 20 }, (_, i) => ({ id: `s${i}`, text: `${i}`, done: false }));
    const id = await homework(list);
    const results = await Promise.all(list.map((step) => tick(id, step.id, true)));
    expect(results.map((r) => r.error)).toEqual(list.map(() => null));
    expect(await stored(id)).toEqual(list.map((step) => ({ ...step, done: true })));
  });
});
