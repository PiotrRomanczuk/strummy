/**
 * RLS coverage for `notification_log`, `notification_queue`, and
 * `notification_preferences` (spec 08 gap — audit finding #12). Only
 * `in_app_notifications` had a real RLS test before this file; these three
 * back the actual email delivery pipeline and preference toggles, so a
 * cross-user read here would leak another user's email/template data.
 */

import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '../index';

describeIfRls('notification_log / notification_queue / notification_preferences RLS', () => {
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 30_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  describe('notification_log', () => {
    let logId: string;

    beforeAll(async () => {
      const { data, error } = await fx.service
        .from('notification_log')
        .insert({
          notification_type: 'lesson_reminder_24h',
          recipient_profile_id: fx.studentA1.id,
          recipient_email: fx.studentA1.email,
          subject: 'RLS test reminder',
        })
        .select('id')
        .single();
      if (error || !data) throw new Error(`seed notification_log failed: ${error?.message}`);
      logId = (data as { id: string }).id;
    });

    afterAll(async () => {
      if (logId) await fx.service.from('notification_log').delete().eq('id', logId);
    });

    it('the recipient can read their own log entry', async () => {
      const { data, error } = await fx.studentA1.client
        .from('notification_log')
        .select('id')
        .eq('id', logId);
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    });

    it("another student cannot read someone else's log entry", async () => {
      const { data, error } = await fx.studentB1.client
        .from('notification_log')
        .select('id')
        .eq('id', logId);
      expect(error).toBeNull();
      expect(data ?? []).toHaveLength(0);
    });

    it('a non-service client cannot insert directly (service_role-only write)', async () => {
      const { error } = await fx.studentA1.client.from('notification_log').insert({
        notification_type: 'lesson_reminder_24h',
        recipient_profile_id: fx.studentA1.id,
        recipient_email: fx.studentA1.email,
        subject: 'forged',
      });
      expect(error?.code).toBe('42501');

      const { data: stored } = await fx.service
        .from('notification_log')
        .select('id')
        .eq('recipient_profile_id', fx.studentA1.id);
      expect(stored).toEqual([{ id: logId }]);
    });
  });

  describe('notification_queue', () => {
    let queueId: string;

    beforeAll(async () => {
      const { data, error } = await fx.service
        .from('notification_queue')
        .insert({
          notification_type: 'assignment_due_reminder',
          recipient_profile_id: fx.studentA1.id,
          template_data: {},
          // Max priority: get_pending_notifications orders by priority DESC,
          // so this sorts first regardless of how large the pending backlog is.
          priority: 100,
        })
        .select('id')
        .single();
      if (error || !data) throw new Error(`seed notification_queue failed: ${error?.message}`);
      queueId = (data as { id: string }).id;
    });

    afterAll(async () => {
      if (queueId) await fx.service.from('notification_queue').delete().eq('id', queueId);
    });

    it('the recipient can read their own queued notification', async () => {
      const { data, error } = await fx.studentA1.client
        .from('notification_queue')
        .select('id')
        .eq('id', queueId);
      expect(error).toBeNull();
      expect(data).toHaveLength(1);
    });

    it("another student cannot read someone else's queued notification", async () => {
      const { data, error } = await fx.studentB1.client
        .from('notification_queue')
        .select('id')
        .eq('id', queueId);
      expect(error).toBeNull();
      expect(data ?? []).toHaveLength(0);
    });

    // Regression test: get_pending_notifications declared recipient_email as
    // text but selected profiles.email (citext) unquoted, so the RPC threw
    // "structure of query does not match function result type" on every call
    // in production from 2026-06-22 until this cast was added — the daily
    // dispatcher cron caught the error and silently no-op'd, so no queued
    // notification (student_welcome, assignment_created, ...) was ever sent.
    it('get_pending_notifications returns rows without a citext/text type error', async () => {
      const { data, error } = await fx.service.rpc('get_pending_notifications', {
        batch_size: 50,
      });
      expect(error).toBeNull();
      const row = (data as { id: string; recipient_email: string }[] | null)?.find(
        (r) => r.id === queueId
      );
      expect(row?.recipient_email).toBe(fx.studentA1.email);
    });
  });

  describe('notification_preferences', () => {
    // A new profile gets its rows from `initialize_notification_preferences()`.
    const rowsOf = async (client: TwoTeacherFixture['service'], profileId: string) => {
      const { data, error } = await client
        .from('notification_preferences')
        .select('id, notification_type, enabled')
        .eq('profile_id', profileId)
        .order('id');
      expect(error).toBeNull();
      return data ?? [];
    };

    it("a student reads their own preferences, not another student's", async () => {
      const own = await rowsOf(fx.service, fx.studentA1.id);
      expect(own).not.toEqual([]);
      expect(await rowsOf(fx.studentA1.client, fx.studentA1.id)).toEqual(own);

      expect(await rowsOf(fx.service, fx.studentB1.id)).not.toEqual([]);
      expect(await rowsOf(fx.studentA1.client, fx.studentB1.id)).toEqual([]);
    });

    it("a student switches their own preference, not another student's", async () => {
      const switchOff = (id: string) =>
        fx.studentA1.client
          .from('notification_preferences')
          .update({ enabled: false })
          .eq('id', id)
          .select('id');
      // One named type: two of the others start switched off.
      const recapRow = async (profileId: string) =>
        (await rowsOf(fx.service, profileId)).find(
          (row) => row.notification_type === 'lesson_recap'
        )!;
      const own = await recapRow(fx.studentA1.id);
      const other = await recapRow(fx.studentB1.id);
      expect([own.enabled, other.enabled]).toEqual([true, true]);

      expect(await switchOff(own.id)).toMatchObject({ error: null, data: [{ id: own.id }] });
      expect(await switchOff(other.id)).toMatchObject({ error: null, data: [] });

      expect(await recapRow(fx.studentA1.id)).toEqual({ ...own, enabled: false });
      expect(await recapRow(fx.studentB1.id)).toEqual(other);
    });
  });
});
