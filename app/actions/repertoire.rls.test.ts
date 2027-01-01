/**
 * Repertoire actions on the real database: an action must not report success
 * for a write that RLS refused. A refused update or delete changes no row and
 * raises no error, so the actions read the row back.
 *
 * @see app/actions/repertoire.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { removeFromRepertoireAction, updateRepertoireEntryAction } from './repertoire';

describeIfRls('repertoire actions — a refused write is reported, not hidden', () => {
  let fx: TwoTeacherFixture;
  let entryId: string;

  const entry = async () => {
    const { data } = await fx.service
      .from('student_repertoire')
      .select('id, teacher_notes')
      .eq('id', entryId)
      .maybeSingle();
    return data as { id: string; teacher_notes: string | null } | null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    const songId = await fx.seedSong('repertoire-actions');
    const { data, error } = await fx.service
      .from('student_repertoire')
      .insert({ student_id: fx.studentA1.id, song_id: songId, assigned_by: fx.teacherA.id })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed repertoire failed: ${error?.message}`);
    entryId = data.id;
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it("another teacher's update is refused and the entry keeps its notes", async () => {
    await actAs(fx.teacherB);

    const result = await updateRepertoireEntryAction(entryId, { teacher_notes: 'from B' });

    expect(result).toHaveProperty('error');
    expect((await entry())?.teacher_notes).toBeNull();
  });

  it("another teacher's and the student's removal are refused and the entry stays", async () => {
    for (const user of [fx.teacherB, fx.studentA1]) {
      await actAs(user);
      expect(await removeFromRepertoireAction(entryId)).toEqual({
        error: 'Repertoire entry not found',
      });
    }
    expect(await entry()).not.toBeNull();
  });

  it("the student's own teacher updates and then removes the entry", async () => {
    await actAs(fx.teacherA);

    expect(await updateRepertoireEntryAction(entryId, { teacher_notes: 'from A' })).toEqual({
      success: true,
    });
    expect((await entry())?.teacher_notes).toBe('from A');
    expect(await removeFromRepertoireAction(entryId)).toEqual({ success: true });
    expect(await entry()).toBeNull();
  });
});
