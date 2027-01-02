/**
 * Google sync conflicts on the real dev database (`actAs`): the calendar's
 * count, the conflicts list and the resolve action each see only the calling
 * teacher's conflicts; a student and an anonymous caller get nothing. Then what
 * a resolution writes to the lesson and to the conflict.
 *
 * @see app/actions/calendar-conflicts.ts
 * @see lib/services/sync-conflict-resolver.ts
 * @see lib/services/sync-conflict-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { createClient } from '@/lib/supabase/server';
import { countPendingConflicts, isConflictOwnedBy } from '@/lib/services/sync-conflict-queries';
import {
  applyConflictResolution,
  resolveConflictManually,
  type GoogleEventData,
} from '@/lib/services/sync-conflict-resolver';
import {
  autoResolveOldConflictsAction,
  fetchPendingConflicts,
  resolveConflict,
} from './calendar-conflicts';

describeIfRls('calendar sync conflicts — own lessons only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let conflictA: string;
  let conflictB: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const seedConflict = (lessonId: string, label: string, values: Record<string, unknown> = {}) =>
    seedRow(fx.service, 'sync_conflicts', {
      lesson_id: lessonId,
      google_event_id: `rls-${label}-${token}`,
      conflict_data: { remote_title: `RLS remote ${label} ${token}` },
      status: 'pending',
      ...values,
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

  describe('what is read and written', () => {
    const DAY = 86_400_000;
    const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();
    const REMOTE = {
      remote_title: 'Z kalendarza',
      remote_scheduled_at: '2031-05-06T18:00:00+00:00',
      remote_notes: 'Zmiana w kalendarzu',
    };
    /** As the calendar sends it; no description: the notes were removed there. */
    const EVENT: GoogleEventData = {
      id: `rls-event-${token}`,
      summary: 'Z kalendarza',
      start: { dateTime: '2031-05-06T18:00:00+00:00' },
      updated: '2031-05-01T08:00:00Z',
    };
    let lessonId: string;
    let conflicts: string[];

    const seedOwn = async (label: string, values: Record<string, unknown> = {}) => {
      const id = await seedConflict(lessonId, label, { conflict_data: REMOTE, ...values });
      conflicts.push(id);
      return id;
    };
    const lessonRow = async () => {
      const { data, error } = await fx.service
        .from('lessons')
        .select('teacher_id, title, scheduled_at, notes, updated_at')
        .eq('id', lessonId)
        .single();
      if (error) throw new Error(error.message);
      return data;
    };
    const conflictRow = async (id: string) => {
      const { data, error } = await fx.service
        .from('sync_conflicts')
        .select('status, resolution, resolved_at')
        .eq('id', id)
        .single();
      if (error) throw new Error(error.message);
      return data;
    };
    const PENDING = { status: 'pending', resolution: null, resolved_at: null };
    const resolvedAs = (resolution: string) => ({
      status: 'resolved',
      resolution,
      resolved_at: expect.any(String),
    });

    beforeEach(async () => {
      conflicts = [];
      lessonId = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherB.id,
        student_id: fx.studentB1.id,
        title: 'W aplikacji',
        scheduled_at: '2031-05-06T16:00:00+00:00',
        notes: 'Notatka nauczyciela',
      });
      await actAs(fx.teacherB);
    });

    afterEach(async () => {
      await fx.service.from('sync_conflicts').delete().eq('lesson_id', lessonId);
      await fx.service.from('lessons').delete().eq('id', lessonId);
    });

    it('lists pending conflicts with the lesson as it is now, newest first, without resolved ones', async () => {
      const older = await seedOwn('older', { created_at: '2026-02-01T10:00:00+00:00' });
      const newer = await seedOwn('newer', { created_at: '2026-02-03T10:00:00+00:00' });
      await seedOwn('resolved', { status: 'resolved', resolution: 'use_local' });

      const result = await fetchPendingConflicts();

      const lesson = await lessonRow();
      const entry = (id: string, created_at: string) => ({
        id,
        lesson_id: lessonId,
        conflict_data: REMOTE,
        created_at,
        lesson,
      });
      expect(result).toEqual({
        success: true,
        conflicts: [
          expect.objectContaining({ id: conflictB }),
          entry(newer, '2026-02-03T10:00:00+00:00'),
          entry(older, '2026-02-01T10:00:00+00:00'),
        ],
      });
    });

    it('a list that cannot be read is a failure, not a calendar in sync', async () => {
      expect(
        await withFailingRequest({ table: 'sync_conflicts' }, () => fetchPendingConflicts())
      ).toEqual({ success: false, code: 'load_failed' });
    });

    it('the calendar version goes into the lesson, and only that conflict is closed', async () => {
      const chosen = await seedOwn('chosen');
      const other = await seedOwn('other');

      expect(await resolveConflict(chosen, 'use_remote')).toEqual({ success: true });

      expect(await lessonRow()).toMatchObject({
        title: REMOTE.remote_title,
        scheduled_at: REMOTE.remote_scheduled_at,
        notes: REMOTE.remote_notes,
      });
      const closed = await conflictRow(chosen);
      expect(closed).toEqual(resolvedAs('use_remote'));
      expect(Math.abs(Date.now() - Date.parse(closed.resolved_at))).toBeLessThan(600_000);
      expect(await conflictRow(other)).toEqual(PENDING);
    });

    it('the version of the app leaves the lesson as it was', async () => {
      const id = await seedOwn('local');
      const before = await lessonRow();

      expect(await resolveConflict(id, 'use_local')).toEqual({ success: true });

      expect(await lessonRow()).toEqual(before);
      expect(await conflictRow(id)).toEqual(resolvedAs('use_local'));
    });

    it("the service itself finds neither a missing conflict nor another teacher's", async () => {
      const id = await seedOwn('hidden');
      const before = await lessonRow();
      const notFound = { success: false, error: 'Conflict not found' };
      expect(
        await resolveConflictManually(await createClient(), randomUUID(), 'use_local')
      ).toEqual(notFound);
      await actAs(fx.teacherA);
      expect(await resolveConflictManually(await createClient(), id, 'use_remote')).toEqual(
        notFound
      );
      expect(await lessonRow()).toEqual(before);
      expect(await conflictRow(id)).toEqual(PENDING);
    });

    it.each([
      ['lesson', 'lessons', 'use_remote'],
      ['conflict', 'sync_conflicts', 'use_local'],
    ] as const)(
      'when the %s cannot be written, the answer is a failure and the conflict stays open',
      async (_what, table, resolution) => {
        const id = await seedOwn('refused');
        const before = await lessonRow();
        const supabase = await createClient();
        expect(
          await withFailingRequest({ method: 'PATCH', table }, () =>
            resolveConflictManually(supabase, id, resolution)
          )
        ).toEqual({ success: false, error: 'request failed by the test' });
        expect(await lessonRow()).toEqual(before);
        expect(await conflictRow(id)).toEqual(PENDING);
      }
    );

    describe('closing old conflicts', () => {
      it('closes the pending ones older than seven days in favour of the app, and no others', async () => {
        const old = [
          await seedOwn('old 1', { created_at: daysAgo(8) }),
          await seedOwn('old 2', { created_at: daysAgo(40) }),
        ];
        const recent = await seedOwn('recent', { created_at: daysAgo(6) });
        const ignored = await seedOwn('ignored', { created_at: daysAgo(8), status: 'ignored' });
        const foreign = await seedConflict(fx.lessonA.id, 'foreign', { created_at: daysAgo(8) });
        try {
          const before = await lessonRow();

          expect(await autoResolveOldConflictsAction()).toEqual({
            success: true,
            resolved: 2,
            failed: 0,
          });

          for (const id of old) expect(await conflictRow(id)).toEqual(resolvedAs('use_local'));
          expect(await conflictRow(recent)).toEqual(PENDING);
          expect(await conflictRow(ignored)).toEqual({ ...PENDING, status: 'ignored' });
          expect(await conflictRow(foreign)).toEqual(PENDING);
          expect(await lessonRow()).toEqual(before);

          // Nothing old is left.
          expect(await autoResolveOldConflictsAction()).toEqual({
            success: true,
            resolved: 0,
            failed: 0,
          });
        } finally {
          await fx.service.from('sync_conflicts').delete().eq('id', foreign);
        }
      });

      it('counts each conflict it could not close', async () => {
        for (const label of ['stuck 1', 'stuck 2']) {
          await seedOwn(label, { created_at: daysAgo(8) });
        }
        expect(
          await withFailingRequest({ method: 'PATCH', table: 'sync_conflicts' }, () =>
            autoResolveOldConflictsAction()
          )
        ).toEqual({ success: true, resolved: 0, failed: 2 });
        for (const id of conflicts) expect(await conflictRow(id)).toEqual(PENDING);
      });
    });

    // No sync calls this yet.
    describe('applyConflictResolution', () => {
      const storedConflicts = async () => {
        const { data, error } = await fx.service
          .from('sync_conflicts')
          .select('google_event_id, conflict_data, status, resolution, resolved_at')
          .eq('lesson_id', lessonId);
        if (error) throw new Error(error.message);
        return data;
      };

      it.each([
        ['its description becomes the notes', 'Zmiana w kalendarzu', 'Zmiana w kalendarzu'],
        ['without a description the notes are cleared', undefined, null],
      ])('writes the event into the lesson: %s', async (_what, description, notes) => {
        const event = { ...EVENT, description };
        await applyConflictResolution(await createClient(), lessonId, event, 'use_remote');
        expect(await lessonRow()).toMatchObject({
          title: 'Z kalendarza',
          scheduled_at: '2031-05-06T18:00:00+00:00',
          notes,
        });
        expect(await storedConflicts()).toEqual([]);
      });

      it('writes nothing when the lesson wins', async () => {
        const before = await lessonRow();
        await applyConflictResolution(await createClient(), lessonId, EVENT, 'use_local');
        expect(await lessonRow()).toEqual(before);
        expect(await storedConflicts()).toEqual([]);
      });

      it('stores the event as a pending conflict for the teacher, and leaves the lesson', async () => {
        const before = await lessonRow();
        const described = { ...EVENT, description: 'Zmiana w kalendarzu' };
        await applyConflictResolution(await createClient(), lessonId, described, 'manual_review');
        expect(await lessonRow()).toEqual(before);
        expect(await storedConflicts()).toEqual([
          {
            google_event_id: EVENT.id,
            conflict_data: { ...REMOTE, remote_updated: EVENT.updated },
            ...PENDING,
          },
        ]);
      });
    });
  });
});
