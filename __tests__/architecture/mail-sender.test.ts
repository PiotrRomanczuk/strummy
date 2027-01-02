/**
 * @jest-environment node
 */
/**
 * Production mail goes through Resend, which refuses any sender outside the
 * verified strummy.online domain: `550 The gmail.com domain is not verified`.
 * Building `from` off GMAIL_USER therefore fails at send time, and for admin
 * alerts that failure was invisible — the alert about the failure was the mail
 * that could not be sent. Every sender uses MAIL_FROM from smtp-client.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * `from:` or `to:` with GMAIL_USER in its value: anywhere on the same line, or on a
 * later line of the same value (up to the next comma, or inside its {…} or […]).
 */
const HEADER_FROM_GMAIL_USER = /\b(?:from|to)\s*:\s*(?:.*|[^,;]*|\{[^}]*|\[[^\]]*)\bGMAIL_USER\b/;

const ROOT = process.cwd();

function appSources(): string[] {
  return ['lib', 'app'].flatMap((dir) =>
    readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' })
      .map((file) => join(dir, file))
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
  );
}

describe('mail sender', () => {
  it.each([
    ['on one line', 'from: `"Strummy" <${process.env.GMAIL_USER}>`,'],
    ['split over lines', 'from:\n      `"Strummy" <${process.env.GMAIL_USER}>`,'],
    ['as the recipient', 'to: process.env.ADMIN_EMAIL ?? process.env.GMAIL_USER,'],
    ['after a comma in the name', 'from: `"Strummy, reports" <${process.env.GMAIL_USER}>`,'],
    ['in an address object', "from: { name: 'Strummy', address: process.env.GMAIL_USER },"],
    [
      'in an object over lines',
      "from: {\n name: 'Strummy',\n address: process.env.GMAIL_USER,\n},",
    ],
    ['in a list', 'to: [process.env.ADMIN_EMAIL, process.env.GMAIL_USER],'],
    ['in a list over lines', 'to: [\n process.env.ADMIN_EMAIL,\n process.env.GMAIL_USER,\n],'],
  ])('the scan finds a header built from GMAIL_USER %s', (_label, source) => {
    expect(source).toMatch(HEADER_FROM_GMAIL_USER);
  });

  it('the scan leaves the SMTP login alone', () => {
    const source = 'from: MAIL_FROM,\n auth: { user: process.env.GMAIL_USER }';
    expect(source).not.toMatch(HEADER_FROM_GMAIL_USER);
  });

  it('no production code builds a mail header off GMAIL_USER', () => {
    const sources = appSources();
    expect(sources).toContain(join('lib', 'email', 'smtp-client.ts'));

    const offenders = sources.filter((file) =>
      HEADER_FROM_GMAIL_USER.test(readFileSync(join(ROOT, file), 'utf8'))
    );
    expect(offenders).toEqual([]);
  });
});
