jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

import { createAdminClient } from '@/lib/supabase/admin';
import { __internal, supabaseLogStream } from '../logger/supabase-destination';

const { pinoLogToRow, pinoLevelToName, serializeError } = __internal;

describe('pinoLevelToName', () => {
  it.each([
    [20, 'debug'],
    [30, 'info'],
    [40, 'warn'],
    [50, 'error'],
    [60, 'error'],
  ])('maps pino level %i → %s', (level, expected) => {
    expect(pinoLevelToName(level)).toBe(expected);
  });

  it('returns null for trace and below (we have no trace enum)', () => {
    expect(pinoLevelToName(10)).toBeNull();
    expect(pinoLevelToName(5)).toBeNull();
  });
});

describe('serializeError', () => {
  it('returns null for nullish', () => {
    expect(serializeError(null)).toBeNull();
    expect(serializeError(undefined)).toBeNull();
  });

  it('extracts type/message/stack from an Error-shaped object', () => {
    const out = serializeError({ type: 'Error', message: 'boom', stack: 'stack' });
    expect(out).toEqual({ type: 'Error', message: 'boom', stack: 'stack' });
  });

  it('handles bare string errors', () => {
    const out = serializeError('plain');
    expect(out).toEqual({ type: 'unknown', message: 'plain' });
  });

  it('defaults type to "Error" when missing', () => {
    const out = serializeError({ message: 'no type' });
    expect(out?.type).toBe('Error');
  });
});

describe('pinoLogToRow', () => {
  it('returns null for sub-debug levels', () => {
    expect(pinoLogToRow({ level: 5 })).toBeNull();
  });

  it('maps a basic warn line', () => {
    const row = pinoLogToRow({
      level: 40,
      time: '2026-05-18T00:00:00.000Z',
      prefix: 'API',
      msg: 'slow query',
      requestId: 'req-1',
      userId: 'u-1',
      duration_ms: 1234,
    });
    expect(row).toEqual({
      occurred_at: '2026-05-18T00:00:00.000Z',
      level: 'warn',
      prefix: 'API',
      message: 'slow query',
      request_id: 'req-1',
      profile_id: 'u-1',
      context: { duration_ms: 1234 },
      error: null,
    });
  });

  it('prefers the profile id of the request over the sign-in id', () => {
    const row = pinoLogToRow({ level: 40, userId: 'auth-1', profileId: 'profile-1' });
    expect(row).toMatchObject({ profile_id: 'profile-1', context: null });
  });

  it('attaches serialized error on error-level rows', () => {
    const row = pinoLogToRow({
      level: 50,
      time: '2026-05-18T00:00:00.000Z',
      prefix: 'cron:foo',
      msg: 'job failed',
      err: { type: 'Error', message: 'nope', stack: '…' },
    });
    expect(row?.level).toBe('error');
    expect(row?.error).toEqual({ type: 'Error', message: 'nope', stack: '…' });
  });

  it('omits stdLib pino keys (pid, hostname, app) from context', () => {
    const row = pinoLogToRow({
      level: 40,
      time: '2026-05-18T00:00:00.000Z',
      prefix: 'x',
      msg: 'm',
      pid: 1,
      hostname: 'h',
      app: 'strummy',
      keepMe: 'yes',
    });
    expect(row?.context).toEqual({ keepMe: 'yes' });
    expect(row?.context).not.toHaveProperty('pid');
    expect(row?.context).not.toHaveProperty('hostname');
    expect(row?.context).not.toHaveProperty('app');
  });

  it('falls back to defaults when prefix/message are missing', () => {
    const row = pinoLogToRow({
      level: 40,
      time: '2026-05-18T00:00:00.000Z',
    });
    expect(row?.prefix).toBe('app');
    expect(row?.message).toBe('');
  });

  it('returns null context when no extra fields present', () => {
    const row = pinoLogToRow({
      level: 40,
      time: '2026-05-18T00:00:00.000Z',
      prefix: 'x',
      msg: 'm',
    });
    expect(row?.context).toBeNull();
  });

  it('converts numeric time to ISO string', () => {
    const ts = Date.parse('2026-05-18T00:00:00.000Z');
    const row = pinoLogToRow({ level: 40, time: ts, prefix: 'x', msg: 'm' });
    expect(row?.occurred_at).toBe('2026-05-18T00:00:00.000Z');
  });
});

describe('supabaseLogStream.flush', () => {
  const answerWith = (error: { message: string } | null) => {
    const insert = jest.fn().mockResolvedValue({ error });
    jest
      .mocked(createAdminClient)
      .mockReturnValue({ from: () => ({ insert }) } as unknown as ReturnType<
        typeof createAdminClient
      >);
    return insert;
  };

  it('saves warn and error lines, once, and skips the rest', async () => {
    const insert = answerWith(null);
    supabaseLogStream.write('not json');
    supabaseLogStream.write(JSON.stringify({ level: 30, msg: 'info' }));
    supabaseLogStream.write(JSON.stringify({ level: 40, msg: 'kept' }));
    await supabaseLogStream.flush();
    await supabaseLogStream.flush();
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith([expect.objectContaining({ message: 'kept' })]);
  });

  it('makes a lost batch visible in the server log', async () => {
    const consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
    answerWith({ message: 'timeout' });
    supabaseLogStream.write(JSON.stringify({ level: 50, msg: 'lost' }));
    await supabaseLogStream.flush();
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), 'timeout', { dropped: 1 });
  });
});
