/**
 * `hasGoogleIntegration`, asked through a session: an account with a stored Google
 * token says yes to its owner only. What the calendar and Drive calls rely on.
 */
import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { hasGoogleIntegration, type SupabaseClient } from './calendar-lesson-lookups';

describeIfRls('hasGoogleIntegration', () => {
  let fx: TwoTeacherFixture;
  const ownIntegrations = () =>
    fx.service.from('user_integrations').delete().eq('user_id', fx.teacherA.userId);
  const connect = async (provider: string, access_token: string) => {
    const { error } = await fx.service
      .from('user_integrations')
      .insert({ user_id: fx.teacherA.userId, provider, access_token });
    if (error) throw new Error(error.message);
  };
  const asks = (who: 'teacherA' | 'teacherB', userId = fx.teacherA.userId) =>
    hasGoogleIntegration(fx[who].client as unknown as SupabaseClient, userId);

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);
  afterEach(async () => {
    await ownIntegrations();
  });
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('is true for the owner of a stored token, false for another teacher who asks', async () => {
    await connect('google', 'rls-fake');

    expect(await asks('teacherA')).toBe(true);
    expect(await asks('teacherB')).toBe(false);
  });

  it.each([
    ['nothing is stored', null],
    ['the token is empty', ['google', '']],
    ['only another provider is connected', ['spotify', 'rls-fake']],
  ])('is false when %s', async (_case, stored) => {
    if (stored) await connect(stored[0], stored[1]);

    expect(await asks('teacherA')).toBe(false);
  });

  it('is false for an id that is no account id', async () => {
    await connect('google', 'rls-fake');

    expect(await asks('teacherA', 'u'.repeat(1_000))).toBe(false);
  });
});
