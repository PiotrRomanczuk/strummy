/**
 * @jest-environment node
 *
 * The retry of a refused `system_logs` batch (OpenProject #2736), with a fake
 * client; `supabase-destination.rls.test.ts` runs the same path on a real database.
 */
import { insertLogRows, type SystemLogRow } from './system-log-rows';

const PROFILE = '11111111-1111-4111-8111-111111111111';
const AUTH = '22222222-2222-4222-8222-222222222222';
const STRANGER = '33333333-3333-4333-8333-333333333333';

type Answer = { error: { code?: string; message: string } | null };
const SAVED: Answer = { error: null };
const FK: Answer = { error: { code: '23503', message: 'foreign key' } };

function database(inserts: Answer[], lookup: { data: unknown; error: unknown }) {
  const insert = jest.fn();
  inserts.forEach((answer) => insert.mockResolvedValueOnce(answer));
  const or = jest.fn().mockResolvedValue(lookup);
  const from = (table: string) =>
    table === 'system_logs' ? { insert } : { select: () => ({ or }) };
  const client = { from } as unknown as Parameters<typeof insertLogRows>[0];
  const sent = (attempt: number) =>
    insert.mock.calls[attempt][0].map((row: SystemLogRow) => row.profile_id);
  return { client, insert, or, sent };
}

const rowsOf = (...ids: Array<string | null>) =>
  ids.map((profile_id) => ({ message: 'line', profile_id }) as SystemLogRow);

describe('insertLogRows', () => {
  it('sends a refused batch again with ids the foreign key accepts', async () => {
    const found = { data: [{ id: PROFILE, user_id: AUTH }], error: null };
    const { client, or, sent } = database([FK, SAVED], found);
    const rows = rowsOf(PROFILE, AUTH, STRANGER, 'cron', null);

    await expect(insertLogRows(client, rows)).resolves.toBeNull();
    expect(sent(0)).toEqual([PROFILE, AUTH, STRANGER, 'cron', null]);
    expect(sent(1)).toEqual([PROFILE, PROFILE, null, null, null]);
    expect(or.mock.calls[0][0]).not.toContain('cron');
  });

  it('keeps the lines without a person when the profiles cannot be read', async () => {
    const { client, sent } = database([FK, SAVED], { data: null, error: { message: 'down' } });
    await expect(insertLogRows(client, rowsOf(AUTH))).resolves.toBeNull();
    expect(sent(1)).toEqual([null]);
  });

  it('asks for no profile when no id could be one', async () => {
    const badText: Answer = { error: { code: '22P02', message: 'invalid uuid' } };
    const { client, or, sent } = database([badText, SAVED], { data: [], error: null });
    await insertLogRows(client, rowsOf('cron'));
    expect(or).not.toHaveBeenCalled();
    expect(sent(1)).toEqual([null]);
  });

  it('reports any other error without a second try', async () => {
    const timeout: Answer = { error: { message: 'timeout' } };
    const { client, insert } = database([timeout], { data: [], error: null });
    await expect(insertLogRows(client, rowsOf(AUTH))).resolves.toEqual({ message: 'timeout' });
    expect(insert).toHaveBeenCalledTimes(1);
  });
});
