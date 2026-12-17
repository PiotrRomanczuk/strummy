jest.mock('@sentry/nextjs', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));

import * as Sentry from '@sentry/nextjs';
import { makeConsoleLogger } from './console-backend';
import { isRedactedKey, redactObject, safeStringify } from './shared';

const ADDRESS = 'jan.kowalski@example.com';
const EMAIL_KEYS = [
  'email',
  'user_email',
  'userEmail',
  'student_email',
  'studentEmail',
  'teacher_email',
  'teacherEmail',
  'invite_email',
  'inviteEmail',
  'recipient',
  'EMAIL',
  'parent-email',
];

describe('redactObject: email keys', () => {
  it.each(EMAIL_KEYS)('masks %s', (key) => {
    expect(redactObject({ [key]: ADDRESS })[key]).toBe('<redacted>');
  });

  it('masks nested objects and arrays at any depth', () => {
    const out = redactObject({
      a: { b: { c: { d: { studentEmail: ADDRESS } } } },
      list: [{ email: ADDRESS }, [{ recipient: ADDRESS }]],
    });
    expect(JSON.stringify(out)).not.toContain(ADDRESS);
  });

  it('keeps unrelated keys', () => {
    const input = {
      emailVerified: true,
      email_confirmed_at: 'x',
      template: 'invite',
      total: 3,
      to: 5,
    };
    expect(redactObject(input)).toEqual(input);
  });

  it('leaves Errors intact and survives circular references', () => {
    const err = new Error('boom');
    const loop: Record<string, unknown> = { email: ADDRESS, err };
    loop.self = loop;
    const out = redactObject(loop);
    expect(out.err).toBe(err);
    expect(out.self).toBe('[circular]');
    expect(out.email).toBe('<redacted>');
  });

  it('isRedactedKey does not match bare "to"', () => {
    expect(isRedactedKey('to')).toBe(false);
    expect(isRedactedKey('token')).toBe(true);
  });
});

describe('console backend', () => {
  beforeEach(() => jest.clearAllMocks());

  it('masks email in console output, breadcrumbs and Sentry extra', () => {
    const lines: string[] = [];
    const spies = (['log', 'warn', 'error'] as const).map((m) =>
      jest.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        lines.push(args.map(String).join(' '));
      })
    );
    const log = makeConsoleLogger('t');
    log.info('i', { user: { email: ADDRESS } });
    log.warn('w', { studentEmail: ADDRESS });
    log.error('e', new Error('x'), { invite_email: ADDRESS });
    log.error('e2', 'plain', { recipient: ADDRESS });
    spies.forEach((s) => s.mockRestore());

    expect(lines.join('\n')).not.toContain(ADDRESS);
    const sentry = JSON.stringify([
      (Sentry.addBreadcrumb as jest.Mock).mock.calls,
      (Sentry.captureException as jest.Mock).mock.calls,
      (Sentry.captureMessage as jest.Mock).mock.calls,
    ]);
    expect(sentry).not.toContain(ADDRESS);
    expect(sentry).toContain('<redacted>');
  });

  it('safeStringify masks email', () => {
    expect(safeStringify({ items: [{ teacherEmail: ADDRESS }] })).not.toContain(ADDRESS);
  });
});

describe('pino backend and system_logs row', () => {
  it('masks email in stdout and in the row persisted to system_logs', () => {
    process.env.SYSTEM_LOGS_PERSIST = 'off';
    const chunks: string[] = [];
    const write = jest.spyOn(process.stdout, 'write').mockImplementation((c: unknown) => {
      chunks.push(String(c));
      return true;
    });
    let rows: unknown[] = [];
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { makePinoLogger } = require('./pino-backend') as typeof import('./pino-backend');
      /* eslint-disable @typescript-eslint/no-require-imports */
      const { __internal } =
        require('./supabase-destination') as typeof import('./supabase-destination');
      /* eslint-enable @typescript-eslint/no-require-imports */
      const log = makePinoLogger('t');
      log.warn('w', {
        a: { b: { c: { d: { parentEmail: ADDRESS } } } },
        list: [{ user_email: ADDRESS }],
      });
      log.error('e', new Error('boom'), { email: ADDRESS, template: 'invite' });
      rows = chunks
        .filter((c) => c.startsWith('{'))
        .map((c) => __internal.pinoLogToRow(JSON.parse(c)));
    });
    write.mockRestore();

    expect(chunks.join('')).not.toContain(ADDRESS);
    expect(JSON.stringify(rows)).not.toContain(ADDRESS);
    expect(JSON.stringify(rows)).toContain('invite');
    expect(JSON.stringify(rows)).toContain('boom');
    expect(JSON.stringify((Sentry.captureException as jest.Mock).mock.calls)).not.toContain(
      ADDRESS
    );
  });
});
