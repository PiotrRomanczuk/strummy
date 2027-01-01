/**
 * A checklist item can point to an exercise (`song_id`, a `songs` row). On the
 * real database, under real sessions:
 *  - `getChecklistExercises` — the function the assignment view calls — returns
 *    the exercise with its tab to the student, and leaves out a deleted one,
 *  - ticking through `student_toggle_checklist_item` keeps the item's `song_id`
 *    (the RPC flips `done` with `jsonb_set` and leaves the rest of the element),
 *  - the teacher's tick through the server action keeps it as well,
 *  - the student cannot repoint the item with a direct UPDATE.
 */

import { toggleChecklistItemAction } from '@/app/actions/assignment-checklist';
import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { getChecklistExercises } from './checklist-exercises';

type Item = { id: string; text: string; done: boolean; song_id?: string };

describeIfRls('checklist item linked to an exercise', () => {
  const TAB = 'e|--1-2-3-4--|';
  let fx: TwoTeacherFixture;
  let songId: string;
  let deletedSongId: string;
  let assignmentId: string;

  /** A fixture song (removed by `fx.cleanup()`, swept by title if the run dies) turned into an exercise. */
  const seedExercise = async (label: string, deleted = false): Promise<string> => {
    const id = await fx.seedSong(label);
    const { error } = await fx.service
      .from('songs')
      .update({
        category: 'Ćwiczenia',
        tab_notation: TAB,
        tempo: 80,
        level: 'beginner',
        deleted_at: deleted ? new Date().toISOString() : null,
      })
      .eq('id', id);
    if (error) throw new Error(`seedExercise(${label}) failed: ${error.message}`);
    return id;
  };

  const readChecklist = async (): Promise<Item[]> => {
    const { data, error } = await fx.service
      .from('assignments')
      .select('checklist')
      .eq('id', assignmentId)
      .single();
    if (error) throw new Error(`readChecklist failed: ${error.message}`);
    return (data?.checklist ?? []) as Item[];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are development accounts; the action refuses those.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
    songId = await seedExercise('checklist-exercise');
    deletedSongId = await seedExercise('checklist-exercise-deleted', true);
    const { data, error } = await fx.service
      .from('assignments')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS checklist exercise fixture',
        status: 'not_started',
        checklist: [
          { id: 'x', text: 'Spider walk', done: false, song_id: songId },
          { id: 'y', text: 'Plain step', done: false },
        ],
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`assignment seed failed: ${error?.message ?? 'no row'}`);
    assignmentId = data.id;
  }, 30_000);

  afterAll(async () => {
    // The assignment goes with its users, the songs with the fixture.
    await fx?.cleanup();
  });

  it('returns the exercise with its tab to the student, and not a deleted one', async () => {
    await actAs(fx.studentA1);
    const exercises = await getChecklistExercises([
      { id: 'x', text: 'Spider walk', done: false, song_id: songId },
      { id: 'z', text: 'Gone', done: false, song_id: deletedSongId },
      { id: 'y', text: 'Plain step', done: false },
    ]);

    expect(exercises).toEqual([
      { id: songId, title: expect.any(String), tabNotation: TAB, tempo: 80, level: 'beginner' },
    ]);
  });

  it('returns nothing, and asks nothing, for a list without exercises', async () => {
    await actAs(fx.studentA1);
    expect(await getChecklistExercises([{ id: 'y', text: 'Plain step', done: false }])).toEqual([]);
  });

  it('keeps song_id when the student ticks the item through the RPC', async () => {
    const { error } = await fx.studentA1.client.rpc('student_toggle_checklist_item', {
      p_assignment_id: assignmentId,
      p_item_id: 'x',
      p_done: true,
    });
    expect(error).toBeNull();

    expect(await readChecklist()).toEqual([
      { id: 'x', text: 'Spider walk', done: true, song_id: songId },
      { id: 'y', text: 'Plain step', done: false },
    ]);
  });

  it('keeps song_id when the teacher ticks the item through the action', async () => {
    await actAs(fx.teacherA);
    const result = await toggleChecklistItemAction(assignmentId, 'x', false);
    expect(result).not.toHaveProperty('error');

    const checklist = await readChecklist();
    expect(checklist.find((i) => i.id === 'x')).toEqual({
      id: 'x',
      text: 'Spider walk',
      done: false,
      song_id: songId,
    });
  });

  it('does not let the student repoint the item with a direct UPDATE', async () => {
    await fx.studentA1.client
      .from('assignments')
      .update({ checklist: [{ id: 'x', text: 'Spider walk', done: true }] })
      .eq('id', assignmentId);

    const checklist = await readChecklist();
    expect(checklist).toHaveLength(2);
    expect(checklist.find((i) => i.id === 'x')?.song_id).toBe(songId);
  });
});
