jest.mock('@sentry/nextjs', () => ({
  addBreadcrumb: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
}));
// Sentry's own init is not under test here.
jest.mock('../../sentry.server.config', () => ({}));
jest.mock('../../sentry.edge.config', () => ({}));

import { register } from '../../instrumentation';
import { supabaseLogStream } from './supabase-destination';

/**
 * The `system_logs` stream is attached from instrumentation.ts instead of being
 * imported by the backend (it is server-only; the backend is reachable from
 * client components). These tests pin that hand-off: what is attached gets the
 * warn/error lines, and nothing attached means stdout only, without errors.
 */
const SLOT = '__strummyLogPersistStream';

type Backend = typeof import('./pino-backend');

function restoreEnv(key: string, value: string | undefined): void {
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
}

function loadBackend(persist: string | undefined): Backend {
  const previous = process.env.SYSTEM_LOGS_PERSIST;
  restoreEnv('SYSTEM_LOGS_PERSIST', persist);
  let backend: Backend | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    backend = require('./pino-backend') as Backend;
  });
  restoreEnv('SYSTEM_LOGS_PERSIST', previous);
  return backend as Backend;
}

function captureStdout(): { lines: string[]; restore: () => void } {
  const lines: string[] = [];
  const spy = jest.spyOn(process.stdout, 'write').mockImplementation((chunk: unknown) => {
    lines.push(String(chunk));
    return true;
  });
  return { lines, restore: () => spy.mockRestore() };
}

afterEach(() => {
  delete (globalThis as Record<string, unknown>)[SLOT];
});

describe('pino backend: system_logs stream attached from instrumentation', () => {
  it('forwards warn and error lines, not info, to the attached stream', () => {
    const backend = loadBackend(undefined);
    const persisted: string[] = [];
    backend.attachPersistStream({ write: (chunk) => persisted.push(chunk) });
    const stdout = captureStdout();

    const log = backend.makePinoLogger('probe');
    log.info('info line');
    log.warn('warn line');
    log.error('error line', new Error('boom'));
    stdout.restore();

    expect(persisted).toHaveLength(2);
    expect(persisted[0]).toContain('warn line');
    expect(persisted[1]).toContain('error line');
    expect(stdout.lines.join('')).toContain('info line');
  });

  it('logs to stdout only when nothing is attached (scripts, tests)', () => {
    const backend = loadBackend(undefined);
    const stdout = captureStdout();

    expect(() => backend.makePinoLogger('probe').warn('no stream yet')).not.toThrow();
    stdout.restore();

    expect(stdout.lines.join('')).toContain('no stream yet');
  });

  it('a stream attached after the logger was built still receives lines', () => {
    const backend = loadBackend(undefined);
    const stdout = captureStdout();
    const log = backend.makePinoLogger('probe');
    const persisted: string[] = [];

    backend.attachPersistStream({ write: (chunk) => persisted.push(chunk) });
    log.warn('after attach');
    stdout.restore();

    expect(persisted.join('')).toContain('after attach');
  });

  it('instrumentation attaches the system_logs stream on the Node.js runtime only', async () => {
    const env = { runtime: process.env.NEXT_RUNTIME, tz: process.env.TZ };
    const slot = () => (globalThis as Record<string, unknown>)[SLOT];
    try {
      process.env.NEXT_RUNTIME = 'edge';
      await register();
      expect(slot()).toBeUndefined();

      process.env.NEXT_RUNTIME = 'nodejs';
      await register();
      expect(slot()).toBe(supabaseLogStream);
    } finally {
      restoreEnv('NEXT_RUNTIME', env.runtime);
      restoreEnv('TZ', env.tz);
    }
  });

  it('does not forward anything with SYSTEM_LOGS_PERSIST=off', () => {
    const backend = loadBackend('off');
    const persisted: string[] = [];
    backend.attachPersistStream({ write: (chunk) => persisted.push(chunk) });
    const stdout = captureStdout();

    backend.makePinoLogger('probe').error('not persisted', new Error('x'));
    stdout.restore();

    expect(persisted).toHaveLength(0);
    expect(stdout.lines.join('')).toContain('not persisted');
  });
});
