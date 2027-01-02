/**
 * Notification queue against the real dev database (2026-12-07):
 * - claim_pending_notifications hands each due row to one drain only;
 * - a claim expires, so rows of a killed drain are sent by the next one;
 * - one `pending` row per (type, recipient, entity): the table's trigger drops
 *   a repeated insert (also from SQL producers such as the lesson-recap
 *   trigger) and cancels a row an update would duplicate; queueNotification
 *   reports the repeat as already queued;
 * - only the service role may claim.
 *
 * The cases that claim put their rows at the very front of the queue and hold its
 * lease among the suites, so their claims take exactly this file's rows. The others
 * leave theirs at the default, behind the rows a suite claims. Every row is deleted by id.
 */

import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import {
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { front, withQueueLease } from '@/lib/testing/rls/drain-queue';
import { queueNotification } from './queue-notification';

type ClaimedRow = { id: string; recipient_email: string };

describeIfRls('notification queue — claim and one pending row per entity', () => {
  let fx: TwoTeacherFixture;
  const createdIds: string[] = [];

  async function seedPending(
    count: number,
    place: Partial<ReturnType<typeof front>> = front()
  ): Promise<string[]> {
    const rows = Array.from({ length: count }, () => ({
      notification_type: 'assignment_due_reminder' as const,
      recipient_profile_id: fx.studentA1.id,
      template_data: {},
      ...place,
      entity_type: 'assignment',
      entity_id: randomUUID(),
    }));
    const { data, error } = await fx.service.from('notification_queue').insert(rows).select('id');
    if (error || !data) throw new Error(`seed notification_queue failed: ${error?.message}`);
    const ids = data.map((r) => r.id);
    createdIds.push(...ids);
    return ids;
  }

  async function claim(batch: number, ttlSeconds = 600): Promise<ClaimedRow[]> {
    const { data, error } = await fx.service.rpc('claim_pending_notifications', {
      p_batch_size: batch,
      p_claim_ttl_seconds: ttlSeconds,
    });
    expect(error).toBeNull();
    return (data ?? []) as ClaimedRow[];
  }

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 30_000);

  afterEach(async () => {
    if (createdIds.length === 0) return;
    await fx.service.from('notification_queue').delete().in('id', createdIds.splice(0));
  });

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('two parallel drains get disjoint rows', async () => {
    const [ids, first, second] = await withQueueLease(fx.service, async () => {
      const seeded = await seedPending(4);
      return [seeded, ...(await Promise.all([claim(2), claim(2)]))];
    });
    const firstIds = first.map((r) => r.id);
    const secondIds = second.map((r) => r.id);

    expect(firstIds.filter((id) => secondIds.includes(id))).toEqual([]);
    expect([...firstIds, ...secondIds].sort()).toEqual([...ids].sort());
    expect(first[0]?.recipient_email).toBe(fx.studentA1.email);
  });

  it('a claimed row is skipped until its claim expires', () =>
    withQueueLease(fx.service, async () => {
      const [id] = await seedPending(1);
      expect((await claim(1)).map((r) => r.id)).toEqual([id]);

      const { data: row } = await fx.service
        .from('notification_queue')
        .select('status, claimed_at')
        .eq('id', id)
        .single();
      expect(row?.status).toBe('pending');
      expect(row?.claimed_at).not.toBeNull();

      // Simulate a drain that died an hour ago: the next claim takes the row again.
      const anHourAgo = new Date(Date.now() - 3_600_000).toISOString();
      await fx.service.from('notification_queue').update({ claimed_at: anHourAgo }).eq('id', id);
      expect((await claim(1)).map((r) => r.id)).toEqual([id]);
    }));

  it('drops a second pending row for the same entity, allows one after it was sent', async () => {
    const [id] = await seedPending(1, {});
    const { data: original } = await fx.service
      .from('notification_queue')
      .select('entity_id')
      .eq('id', id)
      .single();
    const duplicate = {
      notification_type: 'assignment_due_reminder' as const,
      recipient_profile_id: fx.studentA1.id,
      template_data: {},
      entity_type: 'assignment',
      entity_id: original?.entity_id ?? null,
    };

    const { data: dropped, error } = await fx.service
      .from('notification_queue')
      .insert(duplicate)
      .select('id');
    expect(error).toBeNull();
    expect(dropped).toEqual([]);
    const { count } = await fx.service
      .from('notification_queue')
      .select('id', { count: 'exact', head: true })
      .eq('entity_id', duplicate.entity_id ?? '')
      .eq('status', 'pending');
    expect(count).toBe(1);

    await fx.service.from('notification_queue').update({ status: 'sent' }).eq('id', id);
    const { data: again, error: againError } = await fx.service
      .from('notification_queue')
      .insert(duplicate)
      .select('id')
      .single();
    expect(againError).toBeNull();
    if (again) createdIds.push(again.id);
  });

  it('queueNotification reports a repeated entry as already queued', async () => {
    const params = {
      type: 'assignment_due_reminder' as const,
      recipientUserId: fx.studentA1.id,
      templateData: {} as never,
      entityType: 'assignment',
      entityId: randomUUID(),
    };

    const first = await queueNotification(params, fx.service);
    if (first.logId) createdIds.push(first.logId);
    const second = await queueNotification(params, fx.service);

    expect(first).toMatchObject({ success: true });
    expect(first.logId).toBeDefined();
    expect(second).toEqual({ success: true, skipped: true });
  });

  it('completing the same lesson twice: both updates pass, one pending recap', async () => {
    const setLesson = async (status: string) => {
      const { error } = await fx.service.from('lessons').update({ status }).eq('id', fx.lessonA.id);
      expect(error).toBeNull();
    };

    await setLesson('COMPLETED');
    await setLesson('SCHEDULED');
    await setLesson('COMPLETED');

    const { data } = await fx.service
      .from('notification_queue')
      .select('id')
      .eq('notification_type', 'lesson_recap')
      .eq('entity_id', fx.lessonA.id)
      .eq('status', 'pending');
    createdIds.push(...(data ?? []).map((r) => r.id));
    expect(data).toHaveLength(1);
  });

  it('an update that would duplicate a pending row cancels that row instead of failing', async () => {
    const entityId = randomUUID();
    const row = (recipient: string) => ({
      notification_type: 'assignment_due_reminder' as const,
      recipient_profile_id: recipient,
      template_data: {},
      entity_type: 'assignment',
      entity_id: entityId,
    });
    const { data, error } = await fx.service
      .from('notification_queue')
      .insert([row(fx.studentA1.id), row(fx.studentB1.id)])
      .select('id, recipient_profile_id');
    expect(error).toBeNull();
    createdIds.push(...(data ?? []).map((r) => r.id));
    const moved = data?.find((r) => r.recipient_profile_id === fx.studentB1.id);

    // Same shape as transfer_shadow_profile_references: move B's rows to A.
    const { error: updateError } = await fx.service
      .from('notification_queue')
      .update({ recipient_profile_id: fx.studentA1.id })
      .eq('id', moved?.id ?? '');
    expect(updateError).toBeNull();

    const { data: after } = await fx.service
      .from('notification_queue')
      .select('status')
      .eq('id', moved?.id ?? '')
      .single();
    expect(after?.status).toBe('cancelled');
  });

  it('only the service role may claim', async () => {
    const env = readRlsEnv();
    const anon = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const args = { p_batch_size: 1 };

    const { error: anonError } = await anon.rpc('claim_pending_notifications', args);
    const { error: userError } = await fx.studentA1.client.rpc('claim_pending_notifications', args);
    const { error: teacherError } = await fx.teacherA.client.rpc(
      'claim_pending_notifications',
      args
    );

    expect(anonError).not.toBeNull();
    expect(userError).not.toBeNull();
    expect(teacherError).not.toBeNull();
  });
});
