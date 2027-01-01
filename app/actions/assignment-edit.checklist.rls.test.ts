/**
 * Saving the edit form while the student works on the checklist, under real
 * sessions (`actAs`). The form cannot tick a step; it only carries the ticks
 * it loaded. By the time the teacher presses "Save" the student may have
 * ticked more, and those ticks are the ones that must be stored.
 *
 * Each case plays the real order of events: the teacher opens the form
 * (`getAssignmentDetail`), the student ticks through
 * `student_toggle_checklist_item`, the teacher saves what the form holds.
 *
 * @see app/actions/assignment-edit.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getAssignmentDetail } from '@/lib/services/assignment-detail-queries';
import type { ChecklistItem } from '@/schemas/AssignmentSchema';
import { updateAssignmentAction } from './assignment-edit';

const step = (id: string, text: string, done = false): ChecklistItem => ({ id, text, done });

describeIfRls('assignment edit form — the student ticks while the teacher edits', () => {
  let fx: TwoTeacherFixture;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const homework = (checklist: ChecklistItem[]) =>
    seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `RLS ticks ${token}`,
      checklist,
    });
  const storedChecklist = async (id: string) => {
    const { data } = await fx.service.from('assignments').select('checklist').eq('id', id).single();
    return (data as { checklist: ChecklistItem[] }).checklist;
  };
  const studentSets = async (id: string, itemId: string, done: boolean) => {
    const { error } = await fx.studentA1.client.rpc('student_toggle_checklist_item', {
      p_assignment_id: id,
      p_item_id: itemId,
      p_done: done,
    });
    if (error) throw new Error(`student tick failed: ${error.message}`);
  };
  /** The checklist as the open edit form holds it. */
  const openForm = async (id: string) => {
    const detail = await getAssignmentDetail(id);
    if (!detail) throw new Error('teacher A cannot open their own homework');
    return detail.checklist;
  };
  const save = (id: string, checklist: ChecklistItem[]) =>
    updateAssignmentAction(id, {
      studentId: fx.studentA1.id,
      title: `RLS ticks ${token} (ed)`,
      checklist,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    await actAs(fx.teacherA);
  }, 60_000);

  // The homework belongs to the fixture accounts and goes with them.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('keeps a step the student ticked after the form was opened', async () => {
    const id = await homework([step('a', 'Intro'), step('b', 'Refren')]);
    const inForm = await openForm(id);
    await studentSets(id, 'a', true);

    await expect(save(id, inForm)).resolves.toEqual({ assignmentId: id });
    expect(await storedChecklist(id)).toEqual([step('a', 'Intro', true), step('b', 'Refren')]);
  });

  it('does not bring back a tick the student took off', async () => {
    const id = await homework([step('a', 'Intro', true)]);
    const inForm = await openForm(id);
    await studentSets(id, 'a', false);

    await save(id, inForm);
    expect(await storedChecklist(id)).toEqual([step('a', 'Intro')]);
  });

  it("takes the teacher's order, text, new and removed steps, and only the ticks from the student", async () => {
    const id = await homework([step('a', 'Intro'), step('b', 'Zwrotka'), step('c', 'Refren')]);
    await openForm(id);
    await studentSets(id, 'a', true);
    await studentSets(id, 'c', true);

    await save(id, [
      step('c', 'Refren w 100 bpm'),
      step('new', 'Nagraj się'),
      step('b', 'Zwrotka'),
    ]);
    expect(await storedChecklist(id)).toEqual([
      step('c', 'Refren w 100 bpm', true),
      step('new', 'Nagraj się'),
      step('b', 'Zwrotka'),
    ]);
  });
});
