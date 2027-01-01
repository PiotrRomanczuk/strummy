/**
 * A forgotten password on the real auth server: `resetPassword` asks for the
 * mail, and the link in it opens the form in any browser, because it carries
 * the session itself. `route.reset-link.rls.test.ts` has the older links.
 *
 * Needs the stack's Mailpit (API port + 3), where the mail lands.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient } from '@/lib/supabase/server';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  currentSession,
  describeIfRls,
  signInAs,
} from '@/lib/testing/rls';
import { extractVerifyLink, fetchMessageBody, waitForEmail } from '@/tests/helpers/mailpit';
import { MAX_FAILED_ATTEMPTS_PER_ACCOUNT, recordFailedAttempt } from '@/lib/auth/account-lockout';
import { resetPassword, signIn } from './actions';

type Account = Awaited<ReturnType<typeof createRlsUser>>;
const SITE = 'http://localhost:3000';

describeIfRls('a password-reset link', () => {
  const service = createServiceClient();
  const accounts: Account[] = [];
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  const account = async (role: 'student' | 'teacher', tag: string) => {
    const made = await createRlsUser(service, role, `reset-${tag}`, { is_development: false });
    accounts.push(made);
    return made;
  };
  const requestLink = async (to: Account): Promise<string> => {
    const since = Date.now() - 1_000;
    expect(await resetPassword(to.email)).toEqual({ success: true });
    const mail = await waitForEmail(to.email, 15_000, since);
    const { html, text } = await fetchMessageBody(mail.ID);
    const link = extractVerifyLink(text || html);
    if (!link) throw new Error('the reset mail carries no verify link');
    return link;
  };
  /** Opens the link as a browser that knows nothing about the request. */
  const open = async (link: string) => {
    const verified = await fetch(link, { redirect: 'manual' });
    const { pathname, search, hash } = new URL(verified.headers.get('location') ?? '');
    return { pathname, search, fragment: new URLSearchParams(hash.slice(1)) };
  };

  beforeAll(() => {
    process.env.NEXT_PUBLIC_SITE_URL = SITE;
  });

  afterAll(async () => {
    if (siteUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = siteUrl;
    for (const { email, userId } of accounts) {
      await service.from('auth_rate_limits').delete().like('identifier', `${email}:%`);
      await service.from('auth_events').delete().eq('user_email', email);
      await service.auth.admin.deleteUser(userId);
    }
  }, 60_000);

  it('signs in a browser that did not ask for it, and the new password replaces the old', async () => {
    const student = await account('student', 'elsewhere');
    actAsAnonymous();
    const link = await requestLink(student);
    // Nothing is left in the browser that asked: the link does not depend on it.
    expect(currentSession().size).toBe(0);

    const { pathname, search, fragment } = await open(link);
    // The site root while the form is not on the auth server's allow-list yet:
    // `RecoveryLinkForwarder` takes it from there.
    expect(['/reset-password', '/']).toContain(pathname);
    expect(search).toBe('');
    expect(fragment.get('type')).toBe('recovery');

    const { auth } = await createClient();
    const adopted = await auth.setSession({
      access_token: fragment.get('access_token') ?? '',
      refresh_token: fragment.get('refresh_token') ?? '',
    });
    expect(adopted.error).toBeNull();
    expect(adopted.data.user?.email).toBe(student.email);
    const fresh = `Fresh-${Date.now()}-a1`;
    expect((await auth.updateUser({ password: fresh })).error).toBeNull();

    await expect(signInAs(student.email, fresh)).resolves.toBeTruthy();
    await expect(signInAs(student.email, student.password)).rejects.toThrow(/credentials/i);
  }, 60_000);

  it('lets the person in while wrong passwords keep the address locked everywhere', async () => {
    const student = await account('student', 'locked');
    actAsAnonymous();
    for (let place = 1; place <= MAX_FAILED_ATTEMPTS_PER_ACCOUNT; place++) {
      await recordFailedAttempt(`${student.email}:198.51.100.${place}`);
    }
    expect(await signIn(student.email, student.password)).toMatchObject({ locked: true });

    const { fragment } = await open(await requestLink(student));
    const { auth } = await createClient();
    const adopted = await auth.setSession({
      access_token: fragment.get('access_token') ?? '',
      refresh_token: fragment.get('refresh_token') ?? '',
    });
    expect(adopted.data.user?.email).toBe(student.email);
    expect((await auth.updateUser({ password: `Fresh-${Date.now()}-b2` })).error).toBeNull();
  }, 60_000);

  it('works once, and leaves whoever is signed in where they were', async () => {
    const student = await account('student', 'once');
    const teacher = await account('teacher', 'laptop');
    await actAs(teacher);
    const link = await requestLink(student);
    await open(link);

    const { fragment } = await open(link);
    expect(fragment.get('error_code')).toBe('otp_expired');
    expect(fragment.has('access_token')).toBe(false);
    const { data } = await (await createClient()).auth.getUser();
    expect(data.user?.email).toBe(teacher.email);
  }, 60_000);

  it('answers the same for an address nobody has', async () => {
    actAsAnonymous();
    const email = `rls-reset-nobody-${Date.now()}@guitarcrm.local`;
    try {
      expect(await resetPassword(email)).toEqual({ success: true });
    } finally {
      await service.from('auth_rate_limits').delete().like('identifier', `${email}:%`);
    }
  });
});
