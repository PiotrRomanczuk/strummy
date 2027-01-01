/**
 * Top-bar search on the real database. The student query has no teacher filter
 * of its own: what keeps another teacher's students out of the answer is the
 * read policy on `profiles`. Every name and title here carries one token, so
 * the limit of five results is never filled by other rows.
 *
 * @see app/actions/topbar-search.ts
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
import { searchTopbar } from './topbar-search';

describeIfRls('searchTopbar — who finds whom', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  let songId: string;
  /** Accounts made beside the fixture. */
  const extraUserIds: string[] = [];
  const token = `top${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const named = (who: string) => `${who} ${token}`;
  const student = (user: { id: string }, who: string) => ({ id: user.id, name: named(who) });

  const make = async (role: 'admin' | 'student', who: string, row = {}) => {
    const user = await createRlsUser(fx.service, role, who, { full_name: named(who), ...row });
    extraUserIds.push(user.userId);
    return user;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { full_name: named('Anna') });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { full_name: named('Bruno') });
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { full_name: named('Teacher') });
    admin = await make('admin', 'Admin');
    await make('student', 'Deleted', { deleted_at: new Date().toISOString() });
    songId = await fx.seedSong(token);
    const binned = await fx.seedSong(`${token} binned`);
    await updateRow(fx.service, 'songs', binned, { deleted_at: new Date().toISOString() });
  }, 60_000);

  afterAll(async () => {
    const failures: string[] = [];
    await fx?.cleanup().catch((error: Error) => failures.push(error.message));
    for (const userId of extraUserIds) {
      const { error } = await fx.service.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    if (failures.length > 0) throw new Error(`cleanup failed:\n${failures.join('\n')}`);
  });

  it("a teacher finds their own students, not another teacher's", async () => {
    await actAs(fx.teacherA);
    expect((await searchTopbar(token)).students).toEqual([student(fx.studentA1, 'Anna')]);
    await actAs(fx.teacherB);
    expect((await searchTopbar(token)).students).toEqual([student(fx.studentB1, 'Bruno')]);
  });

  it('an admin finds every student by name, without staff and deleted accounts', async () => {
    await actAs(admin);
    expect((await searchTopbar(token.toUpperCase())).students).toEqual([
      student(fx.studentA1, 'Anna'),
      student(fx.studentB1, 'Bruno'),
    ]);
  });

  it('an admin and a student find the song, not the deleted one; the student no people', async () => {
    const songs = [{ id: songId, title: expect.stringContaining(token), author: null }];
    // The read policy shows an admin the deleted song too: only the search leaves it out.
    await actAs(admin);
    expect((await searchTopbar(token)).songs).toEqual(songs);
    await actAs(fx.studentA1);
    expect(await searchTopbar(token)).toEqual({ songs, students: [] });
  });
});
