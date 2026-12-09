/**
 * Assignment templates under real sessions on the dev stack: a teacher reads,
 * changes and deletes only their own templates, an admin may handle any, a
 * student none.
 *
 * @see app/actions/assignment-templates.ts
 * @see lib/services/assignment-template-queries.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { getAssignmentTemplate } from '@/lib/services/assignment-template-queries';
import { deleteAssignmentTemplate, updateAssignmentTemplate } from './assignment-templates';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

describeIfRls('assignment templates — owner only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Login;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const createdIds: string[] = [];

  const seedTemplate = async (teacherId: string, title: string) => {
    const { data, error } = await fx.service
      .from('assignment_templates')
      .insert({ teacher_id: teacherId, title: `${title} ${token}`, checklist: [] })
      .select('id')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'no template');
    createdIds.push((data as { id: string }).id);
    return (data as { id: string }).id;
  };

  const rowOf = async (id: string) => {
    const { data } = await fx.service
      .from('assignment_templates')
      .select('title, teacher_id')
      .eq('id', id);
    return (data?.[0] as { title: string; teacher_id: string } | undefined) ?? null;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Demo accounts may not write; these act as ordinary users.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    admin = await createRlsUser(fx.service, 'admin', `tpl-${token}`, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('assignment_templates').delete().in('id', createdIds);
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it("hides another teacher's template and refuses to change or delete it", async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'Template A');
    await actAs(fx.teacherB);

    expect(await getAssignmentTemplate(templateA)).toBeNull();
    await expect(updateAssignmentTemplate({ id: templateA, title: 'hijack' })).rejects.toThrow(
      'Unauthorized'
    );
    await expect(deleteAssignmentTemplate(templateA)).rejects.toThrow('Unauthorized');
    expect(await rowOf(templateA)).toEqual({
      title: `Template A ${token}`,
      teacher_id: fx.teacherA.id,
    });
  });

  it('lets the owner read and edit, but not hand the template to another teacher', async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'Own');
    await actAs(fx.teacherA);

    expect(await getAssignmentTemplate(templateA)).toMatchObject({
      id: templateA,
      teacherId: fx.teacherA.id,
    });
    await updateAssignmentTemplate({
      id: templateA,
      title: `Renamed ${token}`,
      teacher_id: fx.teacherB.id,
    } as Parameters<typeof updateAssignmentTemplate>[0]);
    expect(await rowOf(templateA)).toEqual({
      title: `Renamed ${token}`,
      teacher_id: fx.teacherA.id,
    });

    await deleteAssignmentTemplate(templateA);
    expect(await rowOf(templateA)).toBeNull();
  });

  it("lets an admin read, edit and delete any teacher's template", async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'For admin');
    await actAs(admin);

    expect(await getAssignmentTemplate(templateA)).toMatchObject({ teacherId: fx.teacherA.id });
    await updateAssignmentTemplate({ id: templateA, title: `Admin ${token}` });
    expect(await rowOf(templateA)).toMatchObject({ title: `Admin ${token}` });
    await deleteAssignmentTemplate(templateA);
    expect(await rowOf(templateA)).toBeNull();
  });

  it('refuses a student and shows them nothing', async () => {
    const templateA = await seedTemplate(fx.teacherA.id, 'Student');
    await actAs(fx.studentA1);

    expect(await getAssignmentTemplate(templateA)).toBeNull();
    await expect(updateAssignmentTemplate({ id: templateA, title: 'x' })).rejects.toThrow(
      'Unauthorized'
    );
    await expect(deleteAssignmentTemplate(templateA)).rejects.toThrow('Unauthorized');
    expect(await rowOf(templateA)).toMatchObject({ teacher_id: fx.teacherA.id });
  });
});
