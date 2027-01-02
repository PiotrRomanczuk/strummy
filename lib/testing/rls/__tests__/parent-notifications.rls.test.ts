/**
 * RLS acceptance tests for in-app notifications of the family (#2729, covers
 * #1101). A parent gets their own copy of a lesson notification (a row under
 * the parent's profile id); the copy must reach only that parent. A parent
 * does not read the child's own notifications, nor another family's, and
 * cannot mark or delete anyone else's.
 */

import {
  createSignedInRlsUser,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';

describeIfRls('in_app_notifications — parent copies stay with the parent', () => {
  let fx: TwoTeacherFixture;
  let parentA: SeededUser;
  let parentB: SeededUser;
  const ids: Record<'parentA' | 'parentB' | 'childA', string> = {
    parentA: '',
    parentB: '',
    childA: '',
  };

  const notification = (profileId: string, title: string) => ({
    profile_id: profileId,
    notification_type: 'lesson_reminder_24h',
    title,
    body: 'rls-parent-notifications',
  });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    const tag = Date.now();
    [parentA, parentB] = await Promise.all(
      ['a', 'b'].map((side) =>
        createSignedInRlsUser(fx.service, 'student', `pn-${side}-${tag}`, {
          is_student: false,
          is_parent: true,
        })
      )
    );
    for (const [parent, child] of [
      [parentA, fx.studentA1],
      [parentB, fx.studentB1],
    ] as const) {
      const { error } = await fx.service
        .from('profiles')
        .update({ parent_id: parent.id })
        .eq('id', child.id);
      if (error) throw new Error(`link parent failed: ${error.message}`);
    }
    ids.parentA = await seedRow(fx.service, 'in_app_notifications', notification(parentA.id, 'A'));
    ids.parentB = await seedRow(fx.service, 'in_app_notifications', notification(parentB.id, 'B'));
    ids.childA = await seedRow(
      fx.service,
      'in_app_notifications',
      notification(fx.studentA1.id, 'child')
    );
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    const { error } = await fx.service
      .from('in_app_notifications')
      .delete()
      .in('id', Object.values(ids).filter(Boolean));
    if (error) failures.push(`in_app_notifications: ${error.message}`);
    await fx?.service
      .from('profiles')
      .update({ parent_id: null })
      .in('id', [fx.studentA1.id, fx.studentB1.id]);
    for (const parent of [parentA, parentB]) {
      if (!parent) continue;
      const { error: userError } = await fx.service.auth.admin.deleteUser(parent.userId);
      if (userError) failures.push(`parent ${parent.email}: ${userError.message}`);
    }
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  const visibleTo = async (user: SeededUser) => {
    const { data, error } = await user.client
      .from('in_app_notifications')
      .select('id')
      .in('id', Object.values(ids));
    expect(error).toBeNull();
    return (data ?? []).map((row) => row.id as string).sort();
  };

  it('a parent reads their own copy, not the child’s notification, not another family’s', async () => {
    expect(await visibleTo(parentA)).toEqual([ids.parentA]);
    expect(await visibleTo(parentB)).toEqual([ids.parentB]);
  });

  it('the child does not read the parent’s copy', async () => {
    expect(await visibleTo(fx.studentA1)).toEqual([ids.childA]);
  });

  it('another family’s parent cannot change or delete a notification that is not theirs', async () => {
    const updated = await parentB.client
      .from('in_app_notifications')
      .update({ title: 'hijacked' })
      .eq('id', ids.parentA)
      .select('id');
    expect(updated.data ?? []).toEqual([]);
    const deleted = await parentB.client
      .from('in_app_notifications')
      .delete()
      .eq('id', ids.parentA)
      .select('id');
    expect(deleted.data ?? []).toEqual([]);
    const { data } = await fx.service
      .from('in_app_notifications')
      .select('title')
      .eq('id', ids.parentA)
      .single();
    expect(data?.title).toBe('A');
  });
});
