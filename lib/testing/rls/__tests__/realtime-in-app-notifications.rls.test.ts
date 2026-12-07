/**
 * Realtime delivery of in-app notifications (migration
 * 20261207200600_realtime_in_app_notifications.sql).
 *
 * The notification bell subscribes to postgres_changes on
 * public.in_app_notifications filtered by profile_id. The test signs in two
 * students, subscribes both to the same filter on student A's profile, inserts
 * a notification for A through the service role, and checks that:
 *   - A receives the INSERT event (the table is in the supabase_realtime
 *     publication);
 *   - B, subscribed with A's filter, receives nothing (realtime applies RLS).
 */
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { describeIfRls, rlsRunId, seedTwoTeachers, type TwoTeacherFixture } from '../index';

const WAIT_MS = 8000;

type Received = { ids: string[] };

function subscribe(
  client: SupabaseClient,
  profileId: string,
  name: string,
  received: Received
): Promise<RealtimeChannel> {
  return new Promise((resolve, reject) => {
    const channel = client
      .channel(name)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'in_app_notifications',
          filter: `profile_id=eq.${profileId}`,
        },
        (payload) => {
          const row = payload.new as { id?: string };
          if (row.id) received.ids.push(row.id);
        }
      )
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') resolve(channel);
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          reject(new Error(`realtime ${name}: ${status} ${err?.message ?? ''}`));
        }
      });
  });
}

async function waitFor(check: () => boolean, ms: number): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (check()) return;
    await new Promise((r) => setTimeout(r, 100));
  }
}

describeIfRls('realtime: in_app_notifications', () => {
  let fx: TwoTeacherFixture;
  const channels: Array<{ client: SupabaseClient; channel: RealtimeChannel }> = [];
  const insertedIds: string[] = [];

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    for (const { client, channel } of channels) {
      await client.removeChannel(channel);
      client.realtime.disconnect();
    }
    if (insertedIds.length > 0) {
      await fx.service.from('in_app_notifications').delete().in('id', insertedIds);
    }
    await fx?.cleanup();
  }, 60_000);

  it('delivers a new notification to its owner and not to another student', async () => {
    const ownerGot: Received = { ids: [] };
    const otherGot: Received = { ids: [] };
    const a = fx.studentA1;
    const b = fx.studentB1;
    const tag = rlsRunId();

    const chA = await subscribe(a.client, a.id, `rt-own-${tag}`, ownerGot);
    channels.push({ client: a.client, channel: chA });
    const chB = await subscribe(b.client, a.id, `rt-other-${tag}`, otherGot);
    channels.push({ client: b.client, channel: chB });

    const { data, error } = await fx.service
      .from('in_app_notifications')
      .insert({
        profile_id: a.id,
        notification_type: 'lesson_rescheduled',
        title: `RLS realtime ${tag}`,
        body: 'realtime delivery check',
      })
      .select('id')
      .single();
    expect(error).toBeNull();
    const id = (data as { id: string }).id;
    insertedIds.push(id);

    await waitFor(() => ownerGot.ids.includes(id), WAIT_MS);
    expect(ownerGot.ids).toContain(id);

    // Give the other subscriber the same window; it must stay empty.
    await new Promise((r) => setTimeout(r, 1500));
    expect(otherGot.ids).not.toContain(id);
  }, 30_000);
});
