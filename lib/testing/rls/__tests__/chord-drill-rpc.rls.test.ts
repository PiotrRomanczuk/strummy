/**
 * student_complete_chord_drill(p_assignment_id, p_score, p_total): the only
 * way a student records a chord-drill result. SECURITY DEFINER, so the checks
 * live inside the function:
 *   - only the assignment's own student may call it (another student, the
 *     teacher and anonymous are refused);
 *   - the assignment must have a drill, must not be cancelled, and the score
 *     must be 0..total with total > 0;
 *   - a valid call completes the assignment and stores {score, total}.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '../index';

const TAG = `rls-drill-${rlsRunId()}-${Date.now().toString(36)}`;
const RPC = 'student_complete_chord_drill';

function anonClient(): SupabaseClient {
  const env = readRlsEnv()!;
  return createClient(env.supabaseUrl, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

describeIfRls('RPC student_complete_chord_drill', () => {
  let fx: TwoTeacherFixture;
  const created: string[] = [];
  const a: Record<string, string> = {};

  const seedAssignment = async (key: string, extra: Record<string, unknown>) => {
    a[key] = await seedRow(fx.service, 'assignments', {
      teacher_id: fx.teacherA.id,
      student_id: fx.studentA1.id,
      title: `${TAG} ${key}`,
      ...extra,
    });
    created.push(a[key]);
  };

  const call = (client: SupabaseClient, id: string, score: number, total: number) =>
    client.rpc(RPC, { p_assignment_id: id, p_score: score, p_total: total });

  const state = async (id: string) => {
    const { data } = await fx.service
      .from('assignments')
      .select('status, chord_drill_result')
      .eq('id', id)
      .single();
    return data as { status: string; chord_drill_result: { score: number; total: number } | null };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const drill = { chord_drill: { chord_ids: ['C', 'G'] } };
    await seedAssignment('drill', drill);
    await seedAssignment('plain', {});
    await seedAssignment('cancelled', { ...drill, status: 'cancelled' });
  }, 90_000);

  afterAll(async () => {
    if (created.length > 0) await fx.service.from('assignments').delete().in('id', created);
    await fx?.cleanup();
  }, 90_000);

  it('anonymous cannot call it', async () => {
    const { error } = await call(anonClient(), a.drill, 1, 2);
    expect(error?.code).toBe('42501');
  });

  it('another student and the teacher are refused; the row is unchanged', async () => {
    for (const client of [fx.studentB1.client, fx.teacherA.client, fx.teacherB.client]) {
      const { error } = await call(client, a.drill, 1, 2);
      expect(error?.code).toBe('42501');
    }
    expect((await state(a.drill)).chord_drill_result).toBeNull();
  });

  it('rejects a bad score, a missing drill, a cancelled or unknown assignment', async () => {
    const s = fx.studentA1.client;
    expect((await call(s, a.drill, 5, 3)).error?.code).toBe('23514');
    expect((await call(s, a.drill, 0, 0)).error?.code).toBe('23514');
    expect((await call(s, a.plain, 1, 2)).error?.code).toBe('23514');
    expect((await call(s, a.cancelled, 1, 2)).error?.code).toBe('23514');
    expect((await call(s, '00000000-0000-4000-8000-000000000000', 1, 2)).error?.code).toBe('P0002');
    expect((await state(a.cancelled)).status).toBe('cancelled');
  });

  it("the assignment's own student completes it with the score", async () => {
    const { error } = await call(fx.studentA1.client, a.drill, 3, 4);
    expect(error).toBeNull();
    const after = await state(a.drill);
    expect(after.status).toBe('completed');
    expect(after.chord_drill_result).toMatchObject({ score: 3, total: 4 });
  });
});
