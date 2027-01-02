/**
 * The unsubscribe link of a notification e-mail on the real database. The
 * recipient opens it from a mail app, mostly signed out, so the signed token
 * alone has to do: no session, only their own preference, only that type, and
 * only once they confirm.
 */
import '@/tests/helpers/no-log-persist';

import { NextRequest } from 'next/server';

import { generateUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';
import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

import { GET, POST } from './route';

const TYPE = 'lesson_reminder_24h';
const OTHER_TYPE = 'assignment_created';

describeIfRls('/api/notifications/unsubscribe', () => {
  const previousSecret = process.env.UNSUBSCRIBE_TOKEN_SECRET;
  let fx: TwoTeacherFixture;

  beforeAll(async () => {
    process.env.UNSUBSCRIBE_TOKEN_SECRET = 'rls-unsubscribe-secret';
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    process.env.UNSUBSCRIBE_TOKEN_SECRET = previousSecret;
    // The preferences cascade with the accounts.
    await fx?.cleanup();
  });

  beforeEach(async () => {
    const { error } = await fx.service.from('notification_preferences').upsert(
      [fx.studentA1, fx.teacherA].flatMap((user) =>
        [TYPE, OTHER_TYPE].map((type) => ({
          profile_id: user.id,
          notification_type: type,
          enabled: true,
        }))
      ),
      { onConflict: 'profile_id,notification_type' }
    );
    if (error) throw new Error(`seed preferences failed: ${error.message}`);
  });

  const link = (token: string, method: 'GET' | 'POST') =>
    new NextRequest(
      `http://localhost:3000/api/notifications/unsubscribe?token=${encodeURIComponent(token)}`,
      { method }
    );

  /** `enabled` of every row this person has for the type: [] when there is none. */
  const preference = async (user: SeededUser, type: string) => {
    const { data, error } = await fx.service
      .from('notification_preferences')
      .select('enabled')
      .eq('profile_id', user.id)
      .eq('notification_type', type);
    if (error) throw new Error(`read preference failed: ${error.message}`);
    return data.map((row) => row.enabled);
  };

  it('opening the link changes nothing and leads to the confirmation page', async () => {
    actAsAnonymous();
    const token = generateUnsubscribeToken(fx.studentA1.id, TYPE);

    const response = await GET(link(token, 'GET'));

    // Temporary: a browser would remember a permanent one, and the page may move.
    expect(response.status).toBe(307);
    const page = new URL(response.headers.get('location') ?? '');
    expect(page.pathname).toBe('/unsubscribe');
    expect(page.searchParams.get('token')).toBe(token);
    expect(await preference(fx.studentA1, TYPE)).toEqual([true]);
  });

  it.each([
    ['pl', { lang: 'pl' }],
    ['xx', {}],
  ])('takes the language of the mail along when the app has it (%s)', async (lang, passedOn) => {
    actAsAnonymous();
    const token = generateUnsubscribeToken(fx.studentA1.id, TYPE);
    const inLanguage = (method: 'GET' | 'POST') =>
      new NextRequest(`${link(token, method).url}&lang=${lang}`, { method });
    const pageParams = (response: Response) =>
      Object.fromEntries(new URL(response.headers.get('location') ?? '').searchParams);

    expect(pageParams(await GET(inLanguage('GET')))).toEqual({ token, ...passedOn });
    expect(pageParams(await POST(inLanguage('POST')))).toEqual({
      success: 'true',
      type: TYPE,
      ...passedOn,
    });
  });

  it("the mail app's own button (RFC 8058) gets an answer, not a redirect", async () => {
    actAsAnonymous();
    const url = link(generateUnsubscribeToken(fx.studentA1.id, TYPE), 'POST').url;

    const response = await POST(
      new NextRequest(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: 'List-Unsubscribe=One-Click',
      })
    );

    expect(response.status).toBe(200);
    expect(await preference(fx.studentA1, TYPE)).toEqual([false]);
  });

  it.each([
    ['signed out', () => actAsAnonymous()],
    ['with someone else signed in on that computer', () => actAs(fx.teacherA)],
    ['signed in as themself', () => actAs(fx.studentA1)],
  ])('confirming stops the mails of the recipient %s', async (_how, session) => {
    await session();

    const response = await POST(link(generateUnsubscribeToken(fx.studentA1.id, TYPE), 'POST'));

    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe(
      `http://localhost:3000/unsubscribe?success=true&type=${TYPE}`
    );
    expect(await preference(fx.studentA1, TYPE)).toEqual([false]);
    // Nothing else moves: not the recipient's other types, not whoever is signed in.
    expect(await preference(fx.studentA1, OTHER_TYPE)).toEqual([true]);
    expect(await preference(fx.teacherA, TYPE)).toEqual([true]);
  });

  it('creates the missing preference (no row counts as enabled) and stays off the second time', async () => {
    const { error } = await fx.service
      .from('notification_preferences')
      .delete()
      .eq('profile_id', fx.studentA1.id)
      .eq('notification_type', TYPE);
    expect(error).toBeNull();
    actAsAnonymous();
    const token = generateUnsubscribeToken(fx.studentA1.id, TYPE);

    await POST(link(token, 'POST'));
    expect(await preference(fx.studentA1, TYPE)).toEqual([false]);

    const again = await POST(link(token, 'POST'));
    expect(again.headers.get('location')).toContain('success=true');
    expect(await preference(fx.studentA1, TYPE)).toEqual([false]);
  });

  it("does not let a signed-in person switch off someone else's mails with their own link", async () => {
    await actAs(fx.teacherA);
    // The teacher's own valid link, with the student's id put in its place.
    const [signature, , ...rest] = generateUnsubscribeToken(fx.teacherA.id, TYPE).split('~');
    const forged = [signature, Buffer.from(fx.studentA1.id).toString('base64url'), ...rest];

    const response = await POST(link(forged.join('~'), 'POST'));

    expect(response.status).toBe(401);
    expect(await preference(fx.studentA1, TYPE)).toEqual([true]);
  });

  it('says so when the account no longer exists', async () => {
    actAsAnonymous();
    const gone = generateUnsubscribeToken('00000000-0000-4000-8000-000000000000', TYPE);

    const response = await POST(link(gone, 'POST'));

    expect(response.headers.get('location')).toContain('error=user_not_found');
  });
});
