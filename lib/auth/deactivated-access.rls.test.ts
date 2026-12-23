/**
 * After an admin deactivates a person, access ends at once on every path
 * (OpenProject #4060), and the admin's deactivate action never leaves a half
 * state (OpenProject #4059). Real dev stack, real sessions.
 *
 * The person signs in BEFORE the deactivation and keeps the tokens they were
 * issued (`currentSession` / `resumeSession`, and a direct database client),
 * as a browser tab left open would. Every check then uses those tokens:
 *  - an API route through `withApiAuth`, GET and a write;
 *  - a server action through `runAction`;
 *  - PostgREST directly, which never asks the app (the RLS helpers);
 *  - an API key the person created.
 * Reactivation restores all of it.
 *
 * The auth server is real everywhere; only the "ban fails" test makes
 * `auth.admin.updateUserById` answer with an error (`failBan`), because the real
 * one cannot be made to fail on demand outside the last-admin case.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { SupabaseClient } from '@supabase/supabase-js';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  resumeSession,
  rlsSongTitle,
  signInAs,
} from '@/lib/testing/rls';
import {
  apiRequest,
  deleteApiKeys,
  readResponse,
  seedApiKey,
  type SeededApiKey,
} from '@/lib/testing/rls/api-request';
import { GET as getOwnProfile, PUT as putOwnProfile } from '@/app/api/users/profile/route';
import { GET as getLessons } from '@/app/api/lessons/route';
import { PUT as putUser } from '@/app/api/users/[id]/route';
import { updateProfileNameAction } from '@/app/actions/profile-settings';
import { deleteUser } from '@/app/dashboard/actions';

let failBan = false;
jest.mock('@/lib/supabase/admin', () => {
  const actual = jest.requireActual('@/lib/supabase/admin');
  return {
    ...actual,
    createAdminClient: (...args: unknown[]) => {
      const client = actual.createAdminClient(...args);
      const updateUserById = client.auth.admin.updateUserById.bind(client.auth.admin);
      client.auth.admin.updateUserById = (id: string, attributes: unknown) =>
        failBan
          ? Promise.resolve({ data: { user: null }, error: { message: 'ban refused' } })
          : updateUserById(id, attributes);
      return client;
    },
  };
});

type Person = Awaited<ReturnType<typeof createRlsUser>>;
type Role = 'student' | 'teacher';

const form = (fullName: string) => {
  const data = new FormData();
  data.set('full_name', fullName);
  return data;
};

describeIfRls('a deactivated account loses access at once (#4060, #4059)', () => {
  const service = createServiceClient();
  const people: Person[] = [];
  const keyIds: string[] = [];
  const songIds: string[] = [];
  let admin: Person;

  const make = async (role: 'admin' | Role, tag: string) => {
    const person = await createRlsUser(service, role, `deactivated-${tag}`, {
      is_development: false,
    });
    people.push(person);
    return person;
  };
  const profileOf = async (id: string) => {
    const { data, error } = await service
      .from('profiles')
      .select('full_name, is_active, deleted_at')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data as { full_name: string; is_active: boolean; deleted_at: string | null };
  };
  const bannedUntil = async (userId: string) => {
    const { data, error } = await service.auth.admin.getUserById(userId);
    if (error) throw new Error(error.message);
    return (data.user as { banned_until?: string | null }).banned_until ?? null;
  };
  const canSignIn = (person: Person) =>
    signInAs(person.email, person.password).then(
      () => true,
      () => false
    );
  const reactivate = async (person: Person) => {
    await actAs(admin);
    const id = person.id;
    const put = await putUser(
      apiRequest(`/api/users/${id}`, { method: 'PUT', body: { isActive: true } }),
      {
        params: Promise.resolve({ id }),
      }
    );
    expect(put.status).toBe(200);
  };

  beforeAll(async () => {
    admin = await make('admin', 'admin');
  }, 60_000);

  afterAll(async () => {
    failBan = false;
    const failed: string[] = [];
    if (songIds.length > 0) {
      const { error } = await service.from('songs').delete().in('id', songIds);
      if (error) failed.push(`songs: ${error.message}`);
    }
    await deleteApiKeys(service, keyIds).catch((e: Error) => failed.push(e.message));
    for (const person of people) {
      const { error } = await service.auth.admin.deleteUser(person.userId);
      if (error) failed.push(`account ${person.userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  describe.each<Role>(['student', 'teacher'])('a %s', (role) => {
    let person: Person;
    let session: ReadonlyMap<string, string>;
    let direct: SupabaseClient;
    let key: SeededApiKey;

    const ownProfile = async () =>
      readResponse(await getOwnProfile(apiRequest('/api/users/profile')));
    const renameByRoute = async (fullName: string) =>
      readResponse(
        await putOwnProfile(
          apiRequest('/api/users/profile', { method: 'PUT', body: { full_name: fullName } })
        )
      );
    const lessonsByKey = async () =>
      readResponse(await getLessons(apiRequest('/api/lessons', { bearer: key.key })));
    const directPreferences = async () => {
      const { data, error } = await direct.from('notification_preferences').select('id, enabled');
      return { rows: data ?? [], error };
    };
    const directWrite = async () => {
      if (role === 'teacher') {
        const { data, error } = await direct
          .from('songs')
          .insert({ title: rlsSongTitle(`deactivated-${role}`) })
          .select('id');
        for (const row of data ?? []) songIds.push((row as { id: string }).id);
        return { written: (data ?? []).length, error };
      }
      const { data, error } = await direct
        .from('notification_preferences')
        .update({ enabled: true })
        .eq('profile_id', person.id)
        .select('id');
      return { written: (data ?? []).length, error };
    };

    beforeAll(async () => {
      person = await make(role, role);
      key = await seedApiKey(service, person.userId, `deactivated-${role}`);
      keyIds.push(key.id);
      await actAs(person);
      session = currentSession();
      direct = await signInAs(person.email, person.password);
    }, 60_000);

    it('has access while active', async () => {
      resumeSession(session);
      expect((await ownProfile()).status).toBe(200);
      expect((await renameByRoute(`RLS active ${role}`)).status).toBe(200);
      expect(await updateProfileNameAction({}, form(`RLS action ${role}`))).toEqual({
        saved: true,
      });
      expect((await directPreferences()).rows.length).toBeGreaterThan(0);
      expect((await directWrite()).written).toBeGreaterThan(0);
      expect((await lessonsByKey()).status).toBe(200);
    }, 60_000);

    it('loses it on every path once an admin deactivates them, with the session already issued', async () => {
      await actAs(admin);
      expect(await deleteUser(person.id)).toEqual({ success: true });
      expect(await profileOf(person.id)).toMatchObject({ is_active: false });
      expect(await bannedUntil(person.userId)).not.toBeNull();
      expect(await canSignIn(person)).toBe(false);

      resumeSession(session);
      const before = (await profileOf(person.id)).full_name;
      const refused = { status: 401, json: { error: 'Unauthorized' } };
      const outcome = {
        routeGet: await ownProfile(),
        routeWrite: (await renameByRoute('RLS renamed after deactivation')).status,
        action: await updateProfileNameAction({}, form('RLS renamed by action')),
        nameKept: (await profileOf(person.id)).full_name === before,
        directRead: (await directPreferences()).rows.length,
        directWrite: (await directWrite()).written,
        apiKey: await lessonsByKey(),
        // proxy.ts reads it to send the person to the "account deactivated" notice.
        ownRowIsActive: (
          await direct.from('profiles').select('is_active').eq('user_id', person.userId).single()
        ).data,
      };
      expect(outcome).toEqual({
        routeGet: refused,
        routeWrite: 401,
        action: { error: expect.any(String) },
        nameKept: true,
        directRead: 0,
        directWrite: 0,
        apiKey: refused,
        ownRowIsActive: { is_active: false },
      });
    }, 60_000);

    it('gets it back when an admin reactivates them', async () => {
      await reactivate(person);
      expect(await profileOf(person.id)).toMatchObject({ is_active: true, deleted_at: null });
      expect(await canSignIn(person)).toBe(true);

      await actAs(person);
      expect((await ownProfile()).status).toBe(200);
      expect((await directPreferences()).rows.length).toBeGreaterThan(0);
      expect((await lessonsByKey()).status).toBe(200);
    }, 60_000);
  });

  it('a deactivated admin cannot reactivate themselves with the token they still hold', async () => {
    const other = await make('admin', 'self-reactivate');
    const own = await signInAs(other.email, other.password);
    await actAs(admin);
    expect(await deleteUser(other.id)).toEqual({ success: true });

    const { data, error } = await own
      .from('profiles')
      .update({ is_active: true, deleted_at: null })
      .eq('id', other.id)
      .select('id');
    expect({ rows: data ?? [], code: error?.code }).toEqual({ rows: [], code: '42501' });
    expect(await profileOf(other.id)).toMatchObject({ is_active: false });
    const { data: users } = await own.from('profiles').select('id').neq('id', other.id);
    expect(users ?? []).toEqual([]);
  }, 60_000);

  describe('deleteUser', () => {
    it('answers a failed ban with an error and changes nothing', async () => {
      const person = await make('student', 'ban-fails');
      await actAs(admin);
      failBan = true;
      try {
        await expect(deleteUser(person.id)).rejects.toThrow(
          'Could not block sign-in, the person was not deactivated'
        );
      } finally {
        failBan = false;
      }
      expect(await profileOf(person.id)).toMatchObject({ is_active: true, deleted_at: null });
      expect(await bannedUntil(person.userId)).toBeNull();
      expect(await canSignIn(person)).toBe(true);
    }, 60_000);

    it('refuses an unknown profile id with an error, not a success', async () => {
      await actAs(admin);
      await expect(deleteUser('00000000-0000-4000-8000-000000000000')).rejects.toThrow(
        'User not found'
      );
    }, 60_000);
  });
});
