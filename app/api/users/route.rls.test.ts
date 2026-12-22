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
 * POST with an address creates an account: admins only, and never for an
 * address a profile already holds or waits for.
 *
 * @see app/api/users/route.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  RLS_EMAIL_DOMAIN,
  rlsUserMetadata,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { apiRequest, readResponse } from '@/lib/testing/rls/api-request';
import { refuseClaimedProfile } from './create-user-guards';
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
          body: { userId, inviteEmail: `rls-users-${token}@${RLS_EMAIL_DOMAIN}` },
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

  describe('POST with an address — who may create an account, and for whom', () => {
    const accountToken = String(Date.now());
    // The RLS domain: the sweep deletes these accounts if the run is killed.
    const address = (label: string) => `rls-users-${label}-${accountToken}@${RLS_EMAIL_DOMAIN}`;
    const waitingName = `RLS users waiting ${accountToken}`;
    const PROFILE = 'id, user_id, email, full_name, phone, invite_email, is_shadow, updated_at';
    let admin: Awaited<ReturnType<typeof createRlsUser>>;
    let waitingOfA: string;

    const postUser = async (body: Record<string, unknown>) =>
      readResponse<{ id?: string; email?: string; is_shadow?: boolean; error?: string }>(
        await POST(apiRequest('/api/users', { body }))
      );
    const profileOf = async (id: string) => {
      const { data, error } = await fx.service.from('profiles').select(PROFILE).eq('id', id);
      if (error) throw new Error(error.message);
      return data[0];
    };
    /** Sign-in accounts this block created, optionally only one address. */
    const accounts = async (needle = accountToken) => {
      const found: { id: string }[] = [];
      for (let page = 1; ; page++) {
        const { data, error } = await fx.service.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw new Error(error.message);
        found.push(
          ...data.users.filter((u) => u.email?.startsWith('rls-users-') && u.email.includes(needle))
        );
        if (data.users.length < 1000) return found;
      }
    };
    const linksOf = async (studentId: string) => {
      const { data, error } = await fx.service
        .from('teacher_student_links')
        .select('teacher_id')
        .eq('student_id', studentId);
      if (error) throw new Error(error.message);
      return data.map((row: { teacher_id: string }) => row.teacher_id);
    };

    beforeAll(async () => {
      admin = await createRlsUser(fx.service, 'admin', `users-${accountToken}`, {
        is_development: false,
      });
      await actAs(fx.teacherA);
      const { json } = await createShadow(waitingName);
      if (!json.id) throw new Error(`seed waiting student failed: ${json.error}`);
      waitingOfA = json.id;
      createdProfiles.push(waitingOfA);
      await updateRow(fx.service, 'profiles', waitingOfA, { invite_email: address('waiting') });
    }, 60_000);

    afterAll(async () => {
      if (!fx) return;
      const ids = (await accounts()).map((user) => user.id);
      if (admin) ids.push(admin.userId);
      for (const id of ids) {
        const { error } = await fx.service.auth.admin.deleteUser(id);
        if (error) throw new Error(`delete account ${id}: ${error.message}`);
      }
    }, 60_000);

    it("refuses teacher B the invite address of teacher A's student (403)", async () => {
      const before = await profileOf(waitingOfA);
      await actAs(fx.teacherB);
      const { status } = await postUser({ email: address('waiting'), full_name: 'Taken' });
      expect(status).toBe(403);
      expect(before).toMatchObject({ full_name: waitingName, user_id: null });
      expect(await profileOf(waitingOfA)).toEqual(before);
      expect(await linksOf(waitingOfA)).toEqual([fx.teacherA.id]);
      expect(await accounts(address('waiting'))).toEqual([]);
    });

    it('refuses an admin an address a profile waits for, in any letter case (409)', async () => {
      const before = await profileOf(waitingOfA);
      await actAs(admin);
      const { status, json } = await postUser({
        email: address('waiting').toUpperCase(),
        full_name: 'Taken',
      });
      expect(status).toBe(409);
      expect(json.error).toMatch(/already waiting/);
      expect(await profileOf(waitingOfA)).toEqual(before);
      expect(await accounts(address('waiting'))).toEqual([]);
    });

    it('lets an admin create an account for a free address, once (201, then 409)', async () => {
      await actAs(admin);
      // `_` is a character of the address, not a wildcard matching `waiting`.
      const body = { email: address('wait_ng'), full_name: `RLS users fresh ${accountToken}` };
      const { status, json } = await postUser(body);
      expect(status).toBe(201);
      expect(await profileOf(json.id as string)).toMatchObject({
        email: body.email,
        full_name: body.full_name,
        is_shadow: false,
        user_id: (await accounts(body.email))[0].id,
      });
      expect((await postUser({ ...body, email: body.email.toUpperCase() })).status).toBe(409);
    });

    it('lets a teacher add a student without an address (201, shadow)', async () => {
      await actAs(fx.teacherB);
      const { status, json } = await postUser({
        email: '',
        full_name: `RLS users no address ${accountToken}`,
      });
      if (json.id) createdProfiles.push(json.id);
      expect(status).toBe(201);
      expect(json.is_shadow).toBe(true);
      expect(await linksOf(json.id as string)).toEqual([fx.teacherB.id]);
    });

    it('recognises a profile the new account was attached to instead of created', async () => {
      // A profile added after the address check cannot be timed through the
      // route, so the account is created directly and the guard reads the row.
      const profileId = await seedRow(fx.service, 'profiles', {
        full_name: `RLS users late ${accountToken}`,
        invite_email: address('late'),
        is_shadow: true,
      });
      createdProfiles.push(profileId);
      const { data, error } = await fx.service.auth.admin.createUser({
        email: address('late'),
        email_confirm: true,
        user_metadata: rlsUserMetadata(),
      });
      if (error || !data.user) throw new Error(`create account failed: ${error?.message}`);
      const { data: claimed } = await fx.service
        .from('profiles')
        .select('id, created_at, updated_at')
        .eq('user_id', data.user.id)
        .single();
      expect(claimed?.id).toBe(profileId);
      expect(refuseClaimedProfile(claimed!, data.user.id)?.status).toBe(409);
    });
  });
});
