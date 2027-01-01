/**
 * Assignment templates under real sessions on the dev stack: a teacher reads,
 * makes, changes and deletes only their own templates, an admin may handle
 * any, a student none, and every refusal comes back as a code.
 *
 * @see app/actions/assignment-templates.ts
 * @see lib/services/assignment-template-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getAssignmentTemplate } from '@/lib/services/assignment-template-queries';
import {
  createAssignmentTemplate,
  deleteAssignmentTemplate,
  saveAssignmentAsTemplate,
  updateAssignmentTemplate,
} from './assignment-templates';

type Login = Awaited<ReturnType<typeof createRlsUser>>;
type Row = { title: string; teacher_id: string; description: string | null; checklist: unknown };

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

describeIfRls('assignment templates — owner only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  let demoTeacher: Login;
  let assignmentA: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const seedTemplate = async (teacherId: string, title: string) => {
    const { data, error } = await fx.service
      .from('assignment_templates')
      .insert({ teacher_id: teacherId, title: `${title} ${token}`, checklist: [] })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'no template');
    return (data as { id: string }).id;
  };

  const rowOf = async (id: string) => {
    const { data } = await fx.service
      .from('assignment_templates')
      .select('title, teacher_id, description, checklist')
      .eq('id', id);
    return (data?.[0] as Row | undefined) ?? null;
  };

  const idOf = (result: { templateId: string } | { error: string }) => {
    if ('error' in result) throw new Error(result.error);
    return result.templateId;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts may not write; these act as ordinary users.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', `tpl-${token}`, { is_development: false });
    demoTeacher = await createRlsUser(fx.service, 'teacher', `tpl-demo-${token}`);
    const { data, error } = await fx.service
      .from('assignments')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: `Source ${token}`,
        description: 'Brief',
        status: 'not_started',
        checklist: [{ id: 'c1', text: 'Scale', done: true }],
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'no assignment');
    assignmentA = (data as { id: string }).id;
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('assignment_templates').delete().like('title', `%${token}%`);
    await fx.service.from('assignments').delete().eq('id', assignmentA);
    for (const user of [admin, demoTeacher]) {
      if (user) await fx.service.auth.admin.deleteUser(user.userId);
    }
    await fx.cleanup();
  });

  it('refuses anonymous, demo and student callers with codes and writes nothing', async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'Guarded');
    const input = { title: `Nope ${token}`, teacher_id: fx.teacherA.id, checklist: [] };
    const cases: [() => Promise<void> | void, string][] = [
      [() => actAsAnonymous(), 'unauthorized'],
      [() => actAs(demoTeacher), 'demo_blocked'],
      [() => actAs(fx.studentA1), 'forbidden'],
    ];
    for (const [signIn, error] of cases) {
      await signIn();
      await expect(createAssignmentTemplate(input)).resolves.toEqual({ error });
      await expect(saveAssignmentAsTemplate(assignmentA)).resolves.toEqual({ error });
      await expect(updateAssignmentTemplate({ id: templateA, title: 'x' })).resolves.toEqual({
        error,
      });
      await expect(deleteAssignmentTemplate(templateA)).resolves.toEqual({ error });
    }
    expect(await rowOf(templateA)).toMatchObject({ title: `Guarded ${token}` });
  });

  it('creates a template owned by the caller, whatever owner the form sends', async () => {
    await actAs(fx.teacherB);
    const checklist = [{ id: 'k1', text: 'Chords', done: false }];
    const id = idOf(
      await createAssignmentTemplate({
        title: `Made by B ${token}`,
        teacher_id: fx.teacherA.id,
        checklist,
      })
    );
    expect(await rowOf(id)).toMatchObject({ teacher_id: fx.teacherB.id, checklist });
    await expect(
      createAssignmentTemplate({ title: '', teacher_id: fx.teacherB.id, checklist: [] })
    ).resolves.toEqual({ error: 'invalid' });
  });

  it('saves an own assignment as a template with the checklist unchecked', async () => {
    await actAs(fx.teacherA);
    const id = idOf(await saveAssignmentAsTemplate(assignmentA));
    expect(await rowOf(id)).toEqual({
      title: `Source ${token}`,
      teacher_id: fx.teacherA.id,
      description: 'Brief',
      checklist: [{ id: 'c1', text: 'Scale', done: false }],
    });
    await expect(saveAssignmentAsTemplate(MISSING_ID)).resolves.toEqual({ error: 'not_found' });
  });

  it("cannot copy another teacher's assignment", async () => {
    await actAs(fx.teacherB);
    await expect(saveAssignmentAsTemplate(assignmentA)).resolves.toEqual({ error: 'not_found' });
  });

  it("hides another teacher's template and refuses to change or delete it", async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'Template A');
    await actAs(fx.teacherB);

    expect(await getAssignmentTemplate(templateA)).toBeNull();
    await expect(updateAssignmentTemplate({ id: templateA, title: 'hijack' })).resolves.toEqual({
      error: 'not_found',
    });
    await expect(deleteAssignmentTemplate(templateA)).resolves.toEqual({ error: 'not_found' });
    expect(await rowOf(templateA)).toMatchObject({
      title: `Template A ${token}`,
      teacher_id: fx.teacherA.id,
    });
  });

  it('lets the owner edit and delete, but not hand the template to another teacher', async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'Own');
    await actAs(fx.teacherA);

    expect(await getAssignmentTemplate(templateA)).toMatchObject({ teacherId: fx.teacherA.id });
    await expect(
      updateAssignmentTemplate({
        id: templateA,
        title: `Renamed ${token}`,
        teacher_id: fx.teacherB.id,
      } as Parameters<typeof updateAssignmentTemplate>[0])
    ).resolves.toEqual({ templateId: templateA });
    expect(await rowOf(templateA)).toMatchObject({
      title: `Renamed ${token}`,
      teacher_id: fx.teacherA.id,
    });
    await expect(updateAssignmentTemplate({ id: templateA, title: '' })).resolves.toEqual({
      error: 'invalid',
    });
    await expect(updateAssignmentTemplate({ id: MISSING_ID, title: 'x' })).resolves.toEqual({
      error: 'not_found',
    });

    await expect(deleteAssignmentTemplate(templateA)).resolves.toEqual({ deletedId: templateA });
    expect(await rowOf(templateA)).toBeNull();
  });

  it("lets an admin read, edit and delete any teacher's template", async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'For admin');
    await actAs(admin);

    expect(await getAssignmentTemplate(templateA)).toMatchObject({ teacherId: fx.teacherA.id });
    await updateAssignmentTemplate({ id: templateA, title: `Admin ${token}` });
    expect(await rowOf(templateA)).toMatchObject({
      title: `Admin ${token}`,
      teacher_id: fx.teacherA.id,
    });
    await expect(deleteAssignmentTemplate(templateA)).resolves.toEqual({ deletedId: templateA });
    expect(await rowOf(templateA)).toBeNull();
  });
});
