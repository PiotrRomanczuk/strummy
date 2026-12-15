/**
 * /api/users on the real database: the gate (`withApiAuth`) and who reaches
 * whose students.
 *
 * GET runs on the caller's cookie client, so RLS plus the handler's own
 * teacher filter decide what a teacher lists. POST creates a shadow student
 * with the caller's client (the DB links it to the creating teacher). PATCH
 * reads and updates on the caller's client before the admin client sends the
 * invite, so a profile another teacher owns must stop it before that point.
 * Real route handlers, real sessions (`actAs`); every write is read back.
 * No test here sends an invite e-mail: PATCH is only called where it must fail.
 *
 * @see app/api/users/route.ts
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
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { GET, PATCH, POST } from './route';

type UserList = { data?: { id: string }[]; error?: string };

describeIfRls('/api/users — gate and teacher isolation on the real database', () => {
  let fx: TwoTeacherFixture;
  let shadowOfB: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const shadowName = `RLS users shadow ${token}`;
  const createdProfiles: string[] = [];

  const list = async () => {
    const { status, json } = await readResponse<UserList>(await GET(apiRequest('/api/users')));
    return { status, ids: (json.data ?? []).map((user) => user.id) };
  };
  const createShadow = async (fullName: string) =>
    readResponse<{ id?: string; error?: string }>(
      await POST(
        apiRequest('/api/users', {
          body: { full_name: fullName, isStudent: true, skillLevel: 'beginner' },
        })
      )
    );
  const setInvite = async (userId: string) =>
    readResponse(
      await PATCH(
        apiRequest('/api/users', {
          method: 'PATCH',
          body: { userId, inviteEmail: `rls-users-${token}@example.com` },
        })
      )
    );
  const profilesNamed = async (fullName: string) => {
    const { data } = await fx.service.from('profiles').select('id').eq('full_name', fullName);
    return (data ?? []).map((row: { id: string }) => row.id);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Seeded accounts are demo accounts; the gate refuses them on writes.
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    await actAs(fx.teacherB);
    const { status, json } = await createShadow(shadowName);
    if (status !== 201 || !json.id) throw new Error(`seed shadow failed: ${status} ${json.error}`);
    shadowOfB = json.id;
    createdProfiles.push(shadowOfB);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Shadow profiles have no auth user to cascade from; their links cascade.
    const leftovers = await profilesNamed(`RLS users denied ${token}`);
    const ids = [...createdProfiles, ...leftovers];
    if (ids.length > 0) await fx.service.from('profiles').delete().in('id', ids);
    await fx.cleanup();
  });

  describe('the gate', () => {
    it('refuses an anonymous caller on every method (401)', async () => {
      actAsAnonymous();
      expect((await list()).status).toBe(401);
      expect((await createShadow(`RLS users denied ${token}`)).status).toBe(401);
      expect((await setInvite(shadowOfB)).status).toBe(401);
    });

    it('refuses a student on writes (403) and writes nothing', async () => {
      await actAs(fx.studentA1);
      expect((await createShadow(`RLS users denied ${token}`)).status).toBe(403);
      expect(await profilesNamed(`RLS users denied ${token}`)).toEqual([]);
      expect((await setInvite(shadowOfB)).status).toBe(403);
    });
  });

  describe('GET — each teacher lists only their own students', () => {
    it("teacher A sees their student, not teacher B's students", async () => {
      await actAs(fx.teacherA);
      const { status, ids } = await list();
      expect(status).toBe(200);
      expect(ids).toContain(fx.studentA1.id);
      expect(ids).not.toContain(fx.studentB1.id);
      expect(ids).not.toContain(shadowOfB);
    });

    it('teacher B sees their student and the shadow they created', async () => {
      await actAs(fx.teacherB);
      const { ids } = await list();
      expect(ids).toEqual(expect.arrayContaining([fx.studentB1.id, shadowOfB]));
      expect(ids).not.toContain(fx.studentA1.id);
    });

    it('a student sees only their own profile', async () => {
      await actAs(fx.studentA1);
      expect((await list()).ids).toEqual([fx.studentA1.id]);
    });
  });

  describe("PATCH — teacher A cannot touch teacher B's student", () => {
    it("refuses teacher A on B's shadow and leaves the row unchanged", async () => {
      await actAs(fx.teacherA);
      const { status } = await setInvite(shadowOfB);
      // The RLS update matches no row, so the handler stops before the
      // invite (502 would mean it got that far). Today that stop is a 500;
      // mapping it to 404/403 belongs to the error-shape work.
      expect([403, 404, 500]).toContain(status);
      const { data } = await fx.service
        .from('profiles')
        .select('invite_email')
        .eq('id', shadowOfB)
        .single();
      expect(data?.invite_email ?? null).toBeNull();
    });
  });
});
