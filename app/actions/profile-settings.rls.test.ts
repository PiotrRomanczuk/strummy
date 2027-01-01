/**
 * Saving the own profile and the display language — the real server actions
 * under real sessions (`actAs`), on the dev stack. The update is RLS-scoped to
 * the caller (`profiles_update_own`); every assertion reads the row back with
 * the service role, so a "saved" answer that wrote nothing cannot pass.
 *
 * Covers what the unit test profile-settings.test.ts leaves out: the writes.
 *
 * @see app/actions/profile-settings.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  revalidatedPaths,
} from '@/lib/testing/rls';
import { updateProfileNameAction, updateLocaleAction } from './profile-settings';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

describeIfRls('profile settings actions on the real database', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let owner: Login;
  let other: Login;

  const profileOf = async (user: Login) => {
    const { data } = await service
      .from('profiles')
      .select('full_name, first_name, last_name, locale')
      .eq('id', user.id)
      .single();
    return data as {
      full_name: string;
      first_name: string | null;
      last_name: string | null;
      locale: string;
    };
  };

  beforeAll(async () => {
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    owner = await createRlsUser(service, 'student', `profile-owner-${tag}`, {
      is_development: false,
    });
    other = await createRlsUser(service, 'student', `profile-other-${tag}`, {
      is_development: false,
    });
  }, 60_000);

  afterAll(async () => {
    for (const user of [owner, other]) {
      if (user) await service.auth.admin.deleteUser(user.userId);
    }
  });

  it('saves the name of the signed-in owner and touches no one else', async () => {
    const before = await profileOf(other);
    await actAs(owner);

    const result = await updateProfileNameAction(
      {},
      form({ full_name: 'RLS Ada Lovelace', first_name: 'Ada' })
    );

    expect(result).toEqual({ saved: true });
    expect(await profileOf(owner)).toMatchObject({
      full_name: 'RLS Ada Lovelace',
      first_name: 'Ada',
    });
    expect(await profileOf(other)).toEqual(before);
    expect(revalidatedPaths).toContain('/dashboard/settings');
  });

  it('stores the name the way the self route does: kept as sent, or derived from the halves', async () => {
    await actAs(owner);
    const withName = (fields: Record<string, string>) => updateProfileNameAction({}, form(fields));

    expect(await withName({ full_name: 'RLS Dr Ada', first_name: 'Ada', last_name: 'L' })).toEqual({
      saved: true,
    });
    expect(await profileOf(owner)).toMatchObject({ full_name: 'RLS Dr Ada', last_name: 'L' });

    expect(await withName({ first_name: 'Grace', last_name: 'Hopper' })).toEqual({ saved: true });
    expect(await profileOf(owner)).toMatchObject({ full_name: 'Grace Hopper' });

    // One half: the other is read from the stored row.
    expect(await withName({ first_name: 'Ada' })).toEqual({ saved: true });
    expect(await profileOf(owner)).toMatchObject({
      full_name: 'Ada Hopper',
      first_name: 'Ada',
      last_name: 'Hopper',
    });

    expect(await withName({ full_name: 'a'.repeat(121) })).toMatchObject({
      fieldErrors: { full_name: expect.any(String) },
    });
    expect((await profileOf(owner)).full_name).toBe('Ada Hopper');
  });

  it('removes the own phone and picture when the form sends them empty, and only then', async () => {
    const contact = async (user: Login) => {
      const { data, error } = await service
        .from('profiles')
        .select('phone, avatar_url')
        .eq('id', user.id)
        .single();
      if (error) throw new Error(error.message);
      return data;
    };
    const filled = { phone: '+48 123 456 789', avatar_url: 'https://cdn.example.com/rls-old.png' };
    for (const user of [owner, other]) {
      const { error } = await service.from('profiles').update(filled).eq('id', user.id);
      if (error) throw new Error(error.message);
    }
    await actAs(owner);

    expect(await updateProfileNameAction({}, form({ full_name: 'RLS Ada' }))).toEqual({
      saved: true,
    });
    expect(await contact(owner)).toEqual(filled);

    expect(
      await updateProfileNameAction({}, form({ full_name: 'RLS Ada', phone: '', avatar_url: '' }))
    ).toEqual({ saved: true });
    expect(await contact(owner)).toEqual({ phone: null, avatar_url: null });
    expect(await contact(other)).toEqual(filled);
  });

  describe('the picture address rule follows the upload switch', () => {
    const NAME = 'NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED';
    const saved = process.env[NAME];
    const EXTERNAL = 'https://cdn.example.com/rls-me.png';
    const storedAvatar = async () => {
      const { data } = await service
        .from('profiles')
        .select('avatar_url')
        .eq('id', owner.id)
        .single();
      return data?.avatar_url ?? null;
    };
    const save = (fields: Record<string, string>) =>
      updateProfileNameAction({}, form({ full_name: 'RLS Ada', ...fields }));

    afterEach(async () => {
      if (saved === undefined) delete process.env[NAME];
      else process.env[NAME] = saved;
      await service.from('profiles').update({ avatar_url: null }).eq('id', owner.id);
    });

    it('stores an external https address only while uploading is off', async () => {
      await actAs(owner);
      delete process.env[NAME];
      expect(await save({ avatar_url: EXTERNAL })).toMatchObject({
        fieldErrors: { avatar_url: expect.any(String) },
      });
      expect(await storedAvatar()).toBeNull();

      process.env[NAME] = 'false';
      expect(await save({ avatar_url: EXTERNAL })).toEqual({ saved: true });
      expect(await storedAvatar()).toBe(EXTERNAL);
    });

    it('lets an unchanged stored external address through while uploading is on', async () => {
      await actAs(owner);
      await service.from('profiles').update({ avatar_url: EXTERNAL }).eq('id', owner.id);
      delete process.env[NAME];

      expect(await save({ avatar_url: EXTERNAL, first_name: 'Ada' })).toEqual({ saved: true });
      expect(await storedAvatar()).toBe(EXTERNAL);
      expect(await save({ avatar_url: 'https://cdn.example.com/other.png' })).toMatchObject({
        fieldErrors: { avatar_url: expect.any(String) },
      });
      expect(await storedAvatar()).toBe(EXTERNAL);
    });
  });

  it('persists the language for the signed-in owner only', async () => {
    const before = await profileOf(other);
    await actAs(owner);

    const result = await updateLocaleAction('pl');

    expect(result).toEqual({});
    expect((await profileOf(owner)).locale).toBe('pl');
    expect(await profileOf(other)).toEqual(before);
  });
});
