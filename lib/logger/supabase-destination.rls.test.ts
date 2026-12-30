/**
 * The `system_logs` writer on the real database (OpenProject #2736): a line
 * reaches the table with the profile it belongs to, and a line naming an id
 * that is no profile does not take the rest of its batch with it.
 */
// First: the app's own logger stays out of the table (see the module).
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createRlsUser,
  createServiceClient,
  describeIfRls,
  type SeededUser,
} from '@/lib/testing/rls';
import { supabaseLogStream } from './supabase-destination';

describeIfRls('supabaseLogStream, on the real database', () => {
  const tag = `log-dest-${randomUUID()}`;
  let service: SupabaseClient;
  let teacher: Omit<SeededUser, 'client'>;

  const write = (msg: string, who: Record<string, string>) =>
    supabaseLogStream.write(
      JSON.stringify({ level: 40, time: new Date().toISOString(), prefix: tag, msg, ...who })
    );

  async function saved(): Promise<Record<string, string | null>> {
    const { data: rows, error } = await service
      .from('system_logs')
      .select('message, profile_id')
      .eq('prefix', tag);
    expect(error).toBeNull();
    return Object.fromEntries((rows ?? []).map((row) => [row.message, row.profile_id]));
  }

  beforeAll(async () => {
    service = createServiceClient();
    teacher = await createRlsUser(service, 'teacher', tag);
  }, 60_000);

  afterAll(async () => {
    if (!service) return;
    await service.from('system_logs').delete().eq('prefix', tag);
    if (teacher) await service.auth.admin.deleteUser(teacher.userId);
  });

  it('saves every line of a batch, each with the right profile or none', async () => {
    expect(teacher.profileId).not.toBe(teacher.userId);
    write('by profile', { profileId: teacher.profileId, userId: teacher.userId });
    write('by auth id', { userId: teacher.userId });
    write('unknown id', { userId: randomUUID() });
    write('not a uuid', { userId: 'cron' });
    write('nobody', {});
    await supabaseLogStream.flush();

    expect(await saved()).toEqual({
      'by profile': teacher.profileId,
      'by auth id': teacher.profileId,
      'unknown id': null,
      'not a uuid': null,
      nobody: null,
    });
  });
});
