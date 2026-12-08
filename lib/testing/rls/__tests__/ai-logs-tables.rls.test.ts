/**
 * RLS for the AI bookkeeping tables: agent_execution_logs, ai_usage_stats,
 * ai_prompt_templates, ai_workflow_runs.
 *
 * Two teachers (A, B), one student, an admin and an anonymous client:
 *   - each profile sees and writes only its own log / usage rows;
 *   - prompt templates: system ones are shared, a user's own are private and
 *     only the author (or admin) may change them; nobody but admin creates a
 *     system template;
 *   - workflow runs belong to the lesson: only who manages the lesson sees or
 *     starts them;
 *   - anonymous sees nothing anywhere.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createServiceClient,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';
import { createClient } from '@supabase/supabase-js';

const TAG = `rls-ai-${rlsRunId()}-${Date.now().toString(36)}`;

function anonClient(): SupabaseClient {
  const env = readRlsEnv()!;
  return createClient(env.supabaseUrl, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function ids(client: SupabaseClient, table: string, wanted: string[]): Promise<string[]> {
  const { data, error } = await client.from(table).select('id').in('id', wanted);
  expect(error).toBeNull();
  return ((data ?? []) as Array<{ id: string }>).map((r) => r.id).sort();
}

describeIfRls('RLS: AI log, usage, template and workflow tables', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  let anon: SupabaseClient;
  const created: Record<string, string[]> = {
    agent_execution_logs: [],
    ai_usage_stats: [],
    ai_prompt_templates: [],
    ai_workflow_runs: [],
  };
  const row: Record<string, string> = {};

  const seed = async (table: string, key: string, values: Record<string, unknown>) => {
    row[key] = await seedRow(fx.service, table, values);
    created[table].push(row[key]);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(createServiceClient(), 'admin', TAG);
    anon = anonClient();
    const log = {
      agent_id: TAG,
      request_id: TAG,
      successful: true,
      execution_time: 1,
      input_hash: TAG,
    };
    await seed('agent_execution_logs', 'logA', { ...log, profile_id: fx.teacherA.id });
    await seed('agent_execution_logs', 'logB', { ...log, profile_id: fx.teacherB.id });
    await seed('ai_usage_stats', 'useA', { profile_id: fx.teacherA.id, model_id: TAG });
    await seed('ai_usage_stats', 'useB', { profile_id: fx.teacherB.id, model_id: TAG });
    const tpl = { category: 'custom', prompt_template: 'x', is_active: true };
    await seed('ai_prompt_templates', 'tplSystem', { ...tpl, name: `${TAG} sys`, is_system: true });
    await seed('ai_prompt_templates', 'tplA', {
      ...tpl,
      name: `${TAG} A`,
      is_system: false,
      created_by: fx.teacherA.id,
    });
    await seed('ai_workflow_runs', 'runA', {
      workflow_type: 'post-lesson',
      lesson_id: fx.lessonA.id,
      current_step: TAG,
      created_by: fx.teacherA.id,
    });
  }, 90_000);

  afterAll(async () => {
    const service = createServiceClient();
    for (const [table, list] of Object.entries(created)) {
      if (list.length > 0) await service.from(table).delete().in('id', list);
    }
    if (admin) await service.auth.admin.deleteUser(admin.userId);
    await fx?.cleanup();
  }, 90_000);

  describe('agent_execution_logs', () => {
    const t = 'agent_execution_logs';
    it('teacher A sees only own log, admin both, anon none', async () => {
      const both = [row.logA, row.logB];
      expect(await ids(fx.teacherA.client, t, both)).toEqual([row.logA]);
      expect(await ids(fx.teacherB.client, t, both)).toEqual([row.logB]);
      expect(await ids(admin.client, t, both)).toEqual([...both].sort());
      expect(await ids(anon, t, both)).toEqual([]);
    });

    it('teacher A cannot write a log for teacher B; own insert works', async () => {
      const base = {
        agent_id: TAG,
        request_id: TAG,
        successful: true,
        execution_time: 1,
        input_hash: TAG,
      };
      const bad = await fx.teacherA.client.from(t).insert({ ...base, profile_id: fx.teacherB.id });
      expect(bad.error?.code).toBe('42501');
      const ok = await fx.teacherA.client
        .from(t)
        .insert({ ...base, profile_id: fx.teacherA.id })
        .select('id')
        .single();
      expect(ok.error).toBeNull();
      created[t].push((ok.data as { id: string }).id);
    });

    it('nobody but the service changes or deletes a log', async () => {
      const upd = await fx.teacherA.client
        .from(t)
        .update({ successful: false })
        .eq('id', row.logA)
        .select('id');
      expect(upd.data ?? []).toEqual([]);
      const del = await fx.teacherA.client.from(t).delete().eq('id', row.logA).select('id');
      expect(del.data ?? []).toEqual([]);
      expect(await ids(fx.service, t, [row.logA])).toEqual([row.logA]);
    });
  });

  describe('ai_usage_stats', () => {
    const t = 'ai_usage_stats';
    it('each profile sees only own usage, admin all, anon none', async () => {
      const both = [row.useA, row.useB];
      expect(await ids(fx.teacherA.client, t, both)).toEqual([row.useA]);
      expect(await ids(fx.studentA1.client, t, both)).toEqual([]);
      expect(await ids(admin.client, t, both)).toEqual([...both].sort());
      expect(await ids(anon, t, both)).toEqual([]);
    });

    it("teacher A cannot change or insert teacher B's usage", async () => {
      const upd = await fx.teacherA.client
        .from(t)
        .update({ request_count: 99 })
        .eq('id', row.useB)
        .select('id');
      expect(upd.data ?? []).toEqual([]);
      const ins = await fx.teacherA.client
        .from(t)
        .insert({ profile_id: fx.teacherB.id, model_id: `${TAG}-x` });
      expect(ins.error?.code).toBe('42501');
    });
  });

  describe('ai_prompt_templates', () => {
    const t = 'ai_prompt_templates';
    it("system templates are shared; A's own stays private to A and admin", async () => {
      const both = [row.tplSystem, row.tplA];
      expect(await ids(fx.teacherA.client, t, both)).toEqual([...both].sort());
      expect(await ids(fx.teacherB.client, t, both)).toEqual([row.tplSystem]);
      expect(await ids(admin.client, t, both)).toEqual([...both].sort());
      expect(await ids(anon, t, both)).toEqual([]);
    });

    it("B cannot edit or delete A's template; nobody edits a system one", async () => {
      const upd = await fx.teacherB.client
        .from(t)
        .update({ description: 'x' })
        .eq('id', row.tplA)
        .select('id');
      expect(upd.data ?? []).toEqual([]);
      const del = await fx.teacherB.client.from(t).delete().eq('id', row.tplA).select('id');
      expect(del.data ?? []).toEqual([]);
      const sys = await fx.teacherA.client
        .from(t)
        .update({ description: 'x' })
        .eq('id', row.tplSystem)
        .select('id');
      expect(sys.data ?? []).toEqual([]);
    });

    it('a teacher cannot create a system template or one in another name', async () => {
      const base = { category: 'custom', prompt_template: 'x', name: `${TAG} bad` };
      const sys = await fx.teacherA.client
        .from(t)
        .insert({ ...base, is_system: true, created_by: fx.teacherA.id });
      expect(sys.error?.code).toBe('42501');
      const other = await fx.teacherA.client
        .from(t)
        .insert({ ...base, is_system: false, created_by: fx.teacherB.id });
      expect(other.error?.code).toBe('42501');
    });
  });

  describe('ai_workflow_runs', () => {
    const t = 'ai_workflow_runs';
    it('only who manages the lesson sees its run', async () => {
      expect(await ids(fx.teacherA.client, t, [row.runA])).toEqual([row.runA]);
      expect(await ids(fx.teacherB.client, t, [row.runA])).toEqual([]);
      expect(await ids(fx.studentA1.client, t, [row.runA])).toEqual([]);
      expect(await ids(anon, t, [row.runA])).toEqual([]);
    });

    it("teacher B cannot start or update a run on teacher A's lesson", async () => {
      const ins = await fx.teacherB.client.from(t).insert({
        workflow_type: 'post-lesson',
        lesson_id: fx.lessonA.id,
        current_step: TAG,
        created_by: fx.teacherB.id,
      });
      expect(ins.error?.code).toBe('42501');
      const upd = await fx.teacherB.client
        .from(t)
        .update({ status: 'failed' })
        .eq('id', row.runA)
        .select('id');
      expect(upd.data ?? []).toEqual([]);
    });
  });
});
