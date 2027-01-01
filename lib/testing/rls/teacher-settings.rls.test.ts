/**
 * RLS for teacher_settings (OpenProject #3734): a teacher reads only their own
 * studio settings, a student reads none, an admin reads all.
 */
import { createSignedInRlsUser, describeIfRls, rlsRunId, seedTwoTeachers } from './index';
import type { SeededUser, TwoTeacherFixture } from './index';

const TAG = `rls-tsettings-${rlsRunId()}-${Date.now().toString(36)}`;

describeIfRls('RLS: teacher_settings', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  const settingIds: Record<'a' | 'b', string> = { a: '', b: '' };

  const visible = async (user: SeededUser) => {
    const { data, error } = await user.client
      .from('teacher_settings')
      .select('id')
      .in('id', [settingIds.a, settingIds.b]);
    expect(error).toBeNull();
    return ((data ?? []) as Array<{ id: string }>).map((r) => r.id).sort();
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `${TAG}-admin`);
    for (const [key, teacher] of [
      ['a', fx.teacherA],
      ['b', fx.teacherB],
    ] as const) {
      const { data, error } = await fx.service
        .from('teacher_settings')
        .insert({ profile_id: teacher.id, studio_name: `${TAG}-${key}` })
        .select('id')
        .single();
      if (error) throw new Error(`seed teacher_settings failed: ${error.message}`);
      settingIds[key] = (data as { id: string }).id;
    }
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Rows cascade from the deleted profiles; the admin is a fixture user too.
    await fx.service.from('teacher_settings').delete().in('id', Object.values(settingIds));
    await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it("a teacher reads their own settings, not another teacher's", async () => {
    expect(await visible(fx.teacherA)).toEqual([settingIds.a]);
    expect(await visible(fx.teacherB)).toEqual([settingIds.b]);
  });

  it('a student reads none, an admin reads both', async () => {
    expect(await visible(fx.studentA1)).toEqual([]);
    expect(await visible(admin)).toEqual([settingIds.a, settingIds.b].sort());
  });
});
