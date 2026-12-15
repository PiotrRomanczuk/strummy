/**
 * Personal task board actions under real sessions on the dev stack: each user
 * reads and changes only their own tasks, refusals come back as codes, and a
 * write returns the stored row.
 *
 * @see app/actions/tasks.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { createTask, deleteTask, getTasks, updateTask } from './tasks';

describeIfRls('personal task actions — own tasks only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let taskA: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const createdIds: string[] = [];

  const statusOf = async (id: string) => {
    const { data } = await fx.service.from('task_management').select('status').eq('id', id);
    return (data?.[0] as { status: string } | undefined)?.status ?? null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts may not write; these two act as ordinary teachers.
    for (const user of [fx.teacherA, fx.teacherB]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    const { data, error } = await fx.service
      .from('task_management')
      .insert({ profile_id: fx.teacherA.id, title: `Task A ${token}` })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'no task');
    taskA = (data as { id: string }).id;
    createdIds.push(taskA);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('task_management').delete().in('id', createdIds);
    await fx.cleanup();
  });

  it('refuses an anonymous caller with a code and lists nothing', async () => {
    actAsAnonymous();
    await expect(createTask({ title: 'anon' })).resolves.toEqual({ error: 'unauthorized' });
    await expect(updateTask(taskA, { status: 'COMPLETED' })).resolves.toEqual({
      error: 'unauthorized',
    });
    await expect(deleteTask(taskA)).resolves.toEqual({ error: 'unauthorized' });
    await expect(getTasks()).resolves.toEqual([]);
  });

  it('creates a task for the caller and returns the stored row', async () => {
    await actAs(fx.teacherB);
    const result = await createTask({ title: `  Task B ${token}  ` });
    if ('error' in result) throw new Error(result.error);
    createdIds.push(result.task.id);
    expect(result.task).toMatchObject({
      title: `Task B ${token}`,
      profile_id: fx.teacherB.id,
      status: 'OPEN',
      priority: 'MEDIUM',
    });
    const own = await getTasks();
    expect(own.map((t) => t.id)).toEqual([result.task.id]);
  });

  it("cannot change or delete another user's task", async () => {
    await actAs(fx.teacherB);
    await expect(updateTask(taskA, { status: 'COMPLETED' })).resolves.toEqual({
      error: 'not_found',
    });
    await expect(deleteTask(taskA)).resolves.toEqual({ error: 'not_found' });
    expect(await statusOf(taskA)).toBe('OPEN');
  });

  it('rejects invalid input before touching the database', async () => {
    await actAs(fx.teacherA);
    await expect(createTask({ title: '   ' })).resolves.toEqual({ error: 'invalid' });
    await expect(updateTask('not-a-uuid', { status: 'COMPLETED' })).resolves.toEqual({
      error: 'invalid',
    });
    await expect(updateTask(taskA, {})).resolves.toEqual({ error: 'invalid' });
    const sneaky = { profile_id: fx.teacherB.id } as unknown as { title: string };
    await expect(updateTask(taskA, sneaky)).resolves.toEqual({ error: 'invalid' });
    await expect(deleteTask('nope')).resolves.toEqual({ error: 'invalid' });
  });

  it('updates and deletes the caller’s own task', async () => {
    await actAs(fx.teacherA);
    const updated = await updateTask(taskA, { status: 'IN_PROGRESS' });
    expect(updated).toMatchObject({ task: { id: taskA, status: 'IN_PROGRESS' } });
    await expect(deleteTask(taskA)).resolves.toEqual({ deletedId: taskA });
    expect(await statusOf(taskA)).toBeNull();
  });
});
