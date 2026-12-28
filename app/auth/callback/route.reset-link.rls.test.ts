/**
 * The password-reset link on the real auth server, from the request to the new
 * password: `resetPassword` asks for the mail, the link in it goes through the
 * auth server to this callback, and the callback runs with the cookies of the
 * browser that opened it (`currentSession` / `resumeSession` switch browsers).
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
import { resetPassword } from '../actions';
import { GET } from './route';

type Account = Awaited<ReturnType<typeof createRlsUser>>;
const SITE = 'http://localhost:3000'; // on the auth server's redirect allow-list (config.toml)
const FORM = `${SITE}/reset-password`;
const DEAD_LINK = `${SITE}/auth/auth-code-error`;

describeIfRls('a password-reset link, opened once, again, and elsewhere', () => {
  const service = createServiceClient();
  const accounts: Account[] = [];
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  const account = async (role: 'student' | 'teacher', tag: string) => {
    const made = await createRlsUser(service, role, `reset-link-${tag}`, { is_development: false });
    accounts.push(made);
    return made;
  };
  /** Asks for the mail as the browser whose cookies are in use now, and reads the link in it. */
  const requestLink = async (to: Account): Promise<string> => {
    const since = Date.now() - 1_000;
    expect(await resetPassword(to.email)).toEqual({ success: true });
    const mail = await waitForEmail(to.email, 15_000, since);
    const { html, text } = await fetchMessageBody(mail.ID);
    const link = extractVerifyLink(text || html);
    if (!link) throw new Error('the reset mail carries no verify link');
    return link;
  };
  /** Opens the link: the auth server redirects to the callback, the callback redirects on. */
  const open = async (link: string): Promise<string | null> => {
    const verified = await fetch(link, { redirect: 'manual' });
    const location = new URL(verified.headers.get('location') ?? '');
    expect(`${location.origin}${location.pathname}`).toBe(`${SITE}/auth/callback`);
    return (await GET(new Request(location))).headers.get('location');
  };
  const signedInAs = async () => (await (await createClient()).auth.getUser()).data.user?.email;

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

  it('leads to the form, also when it is opened again, and the new password replaces the old', async () => {
    const student = await account('student', 'again');
    actAsAnonymous();
    const link = await requestLink(student);

    expect(await open(link)).toBe(FORM);
    expect(await signedInAs()).toBe(student.email);

    // The form was left without a new password; the mail is opened once more.
    expect(await open(link)).toBe(`${FORM}#again`);
    expect(await signedInAs()).toBe(student.email);

    const fresh = `Fresh-${Date.now()}-a1`;
    const { error } = await (await createClient()).auth.updateUser({ password: fresh });
    expect(error).toBeNull();
    await expect(signInAs(student.email, fresh)).resolves.toBeTruthy();
    await expect(signInAs(student.email, student.password)).rejects.toThrow(/credentials/i);
  }, 60_000);

  it('gives nobody else a session or the form: another browser, or somebody else signed in', async () => {
    const student = await account('student', 'elsewhere');
    const teacher = await account('teacher', 'laptop');
    actAsAnonymous();
    const link = await requestLink(student);

    // Opened in a browser that did not ask for it (no code verifier there).
    actAsAnonymous();
    expect(await open(link)).toBe(DEAD_LINK);
    expect(currentSession().size).toBe(0);

    // Opened on the teacher's laptop: never "set a new password" for the teacher.
    await actAs(teacher);
    expect(await open(link)).toBe(DEAD_LINK);
    expect(await signedInAs()).toBe(teacher.email);
  }, 60_000);
});
