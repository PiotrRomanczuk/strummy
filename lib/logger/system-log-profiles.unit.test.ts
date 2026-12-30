/**
 * @jest-environment node
 *
 * The retry of a refused `system_logs` batch (OpenProject #2736), without a
 * database; `supabase-destination.rls.test.ts` runs the same path on a real one.
 */
import { createAdminClient } from '@/lib/supabase/admin';
import { supabaseLogStream } from './supabase-destination';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));

const PROFILE = '11111111-1111-4111-8111-111111111111';
const AUTH = '22222222-2222-4222-8222-222222222222';
const STRANGER = '33333333-3333-4333-8333-333333333333';

type Answer = { error: { code?: string; message: string } | null };
const FK: Answer = { error: { code: '23503', message: 'foreign key' } };

function database(inserts: Answer[], lookup: { data: unknown; error: unknown }) {
  const insert = jest.fn();
  inserts.forEach((answer) => insert.mockResolvedValueOnce(answer));
  const or = jest.fn().mockResolvedValue(lookup);
  const from = jest.fn((table: string) =>
    table === 'system_logs' ? { insert } : { select: () => ({ or }) }
  );
  jest
    .mocked(createAdminClient)
    .mockReturnValue({ from } as unknown as ReturnType<typeof createAdminClient>);
  return { insert, or };
}

const write = (msg: string, who: object = {}) =>
  supabaseLogStream.write(JSON.stringify({ level: 40, prefix: 't', msg, ...who }));

const sent = (insert: jest.Mock, attempt: number) =>
  insert.mock.calls[attempt][0].map((row: { profile_id: string | null }) => row.profile_id);

let consoleError: jest.SpyInstance;
beforeEach(() => {
  consoleError = jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('a refused batch', () => {
  it('is sent again with ids the foreign key accepts', async () => {
    const found = { data: [{ id: PROFILE, user_id: AUTH }], error: null };
    const { insert, or } = database([FK, { error: null }], found);
    write('profile', { profileId: PROFILE, userId: AUTH });
    write('auth id', { userId: AUTH });
    write('stranger', { userId: STRANGER });
    write('text', { userId: 'cron' });
    write('nobody');
    await supabaseLogStream.flush();

    expect(sent(insert, 0)).toEqual([PROFILE, AUTH, STRANGER, 'cron', null]);
    expect(sent(insert, 1)).toEqual([PROFILE, PROFILE, null, null, null]);
    expect(or.mock.calls[0][0]).not.toContain('cron');
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('keeps the lines without a person when the profiles cannot be read', async () => {
    const { insert } = database([FK, { error: null }], { data: null, error: { message: 'down' } });
    write('auth id', { userId: AUTH });
    await supabaseLogStream.flush();
    expect(sent(insert, 1)).toEqual([null]);
  });

  it('asks nothing when no id could be a profile', async () => {
    const badText: Answer = { error: { code: '22P02', message: 'invalid uuid' } };
    const { insert, or } = database([badText, { error: null }], { data: [], error: null });
    write('text', { userId: 'cron' });
    await supabaseLogStream.flush();
    expect(or).not.toHaveBeenCalled();
    expect(sent(insert, 1)).toEqual([null]);
  });

  it('is not repeated for any other error, and the loss is visible', async () => {
    const { insert } = database([{ error: { message: 'timeout' } }], { data: [], error: null });
    write('line', { userId: AUTH });
    await supabaseLogStream.flush();
    expect(insert).toHaveBeenCalledTimes(1);
    expect(consoleError).toHaveBeenCalledWith(expect.any(String), 'timeout', { dropped: 1 });
  });
});
