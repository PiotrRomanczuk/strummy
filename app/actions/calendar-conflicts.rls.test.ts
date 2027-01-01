/**
 * Google sync conflicts on the real dev database (`actAs`): the calendar's
 * count, the conflicts list and the resolve action each see only the calling
 * teacher's conflicts; a student and an anonymous caller get nothing.
 *
 * @see app/actions/calendar-conflicts.ts
 * @see lib/services/sync-conflict-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { createClient } from '@/lib/supabase/server';
import { countPendingConflicts, isConflictOwnedBy } from '@/lib/services/sync-conflict-queries';
import { fetchPendingConflicts, resolveConflict } from './calendar-conflicts';

describeIfRls('calendar sync conflicts — own lessons only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let conflictA: string;
  let conflictB: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const seedConflict = (lessonId: string, label: string) =>
    seedRow(fx.service, 'sync_conflicts', {
      lesson_id: lessonId,
      google_event_id: `rls-${label}-${token}`,
      conflict_data: { remote_title: `RLS remote ${label} ${token}` },
      status: 'pending',
    });
  const statusOf = async (id: string) => {
    const { data } = await fx.service.from('sync_conflicts').select('status').eq('id', id).single();
    return (data as { status: string }).status;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture accounts are demo accounts; resolving is a write they would be refused.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    conflictA = await seedConflict(fx.lessonA.id, 'a');
    conflictB = await seedConflict(fx.lessonB.id, 'b');
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('sync_conflicts').delete().in('id', [conflictA, conflictB]);
    await fx.cleanup();
  });

  describe('countPendingConflicts', () => {
    it("counts only the teacher's own pending conflicts", async () => {
      await actAs(fx.teacherA);
      expect(await countPendingConflicts(await createClient(), fx.teacherA.id)).toBe(1);
    });

    it("teacher B asking for teacher A's count gets zero", async () => {
      await actAs(fx.teacherB);
      expect(await countPendingConflicts(await createClient(), fx.teacherA.id)).toBe(0);
    });

    it('a failed read gives no count and no ownership, not a wrong answer', async () => {
      await actAs(fx.teacherA);
      const supabase = await createClient();
      // A malformed uuid makes Postgres reject the query (22P02).
      expect(await countPendingConflicts(supabase, 'not-a-uuid')).toBeNull();
      expect(await isConflictOwnedBy(supabase, 'not-a-uuid', fx.teacherA.id)).toBe(false);
    });

    it('an empty profile id counts nothing', async () => {
      await actAs(fx.teacherA);
      expect(await countPendingConflicts(await createClient(), '')).toBe(0);
    });
  });

  describe('fetchPendingConflicts', () => {
    it('refuses an anonymous caller and a student with a code', async () => {
      actAsAnonymous();
      expect(await fetchPendingConflicts()).toEqual({ success: false, code: 'unauthorized' });
      await actAs(fx.studentA1);
      expect(await fetchPendingConflicts()).toEqual({ success: false, code: 'forbidden' });
    });

    it("lists teacher A's conflict and not teacher B's", async () => {
      await actAs(fx.teacherA);
      const result = await fetchPendingConflicts();
      if (!result.success) throw new Error(result.code);
      const ids = result.conflicts.map((c) => c.id);
      expect(ids).toContain(conflictA);
      expect(ids).not.toContain(conflictB);
    });
  });

  describe('resolveConflict', () => {
    it("teacher B cannot resolve teacher A's conflict and it stays pending", async () => {
      await actAs(fx.teacherB);
      expect(await isConflictOwnedBy(await createClient(), conflictA, fx.teacherB.id)).toBe(false);
      expect(await resolveConflict(conflictA, 'use_local')).toEqual({
        success: false,
        error: 'Conflict not found',
      });
      expect(await statusOf(conflictA)).toBe('pending');
    });

    it('a student cannot resolve a conflict on their own lesson', async () => {
      await actAs(fx.studentA1);
      expect(await resolveConflict(conflictA, 'use_local')).toEqual({
        success: false,
        error: 'Forbidden',
      });
      expect(await statusOf(conflictA)).toBe('pending');
    });

    it('teacher A resolves their own conflict — the refusals are not blanket', async () => {
      await actAs(fx.teacherA);
      expect(await resolveConflict(conflictA, 'use_local')).toEqual({ success: true });
      expect(await statusOf(conflictA)).toBe('resolved');
      expect(await countPendingConflicts(await createClient(), fx.teacherA.id)).toBe(0);
    });
  });
});
