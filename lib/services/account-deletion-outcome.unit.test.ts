import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

jest.mock('server-only', () => ({}));
const logError = jest.fn();
const logInfo = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({
    error: (...a: unknown[]) => logError(...a),
    info: (...a: unknown[]) => logInfo(...a),
  }),
}));

import { checklistKeysOf, knownChecklistKeys } from './account-deletion-checklist';
import { externalCopiesOf, outcomeOf, saveChecklist } from './account-deletion-outcome';

type Result = { data?: unknown; error?: { code?: string } | null };

/** Two queries in a row (read, then update); records every call. */
function fakeDb(results: Result[]) {
  const calls: string[] = [];
  const chain = (result: Result) => {
    const c: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'is', 'update']) {
      c[m] = (...args: unknown[]) => {
        calls.push(`${m}(${JSON.stringify(args)})`);
        return c;
      };
    }
    c.maybeSingle = () => Promise.resolve({ data: null, error: null, ...result });
    return c;
  };
  const db = {
    from: () => {
      const next = results.shift();
      if (!next) throw new Error('unexpected query');
      return chain(next);
    },
  } as unknown as SupabaseClient<Database>;
  return { make: async () => db, calls };
}

const ID = '11111111-1111-4111-8111-111111111111';
const row = (over: Record<string, unknown> = {}) => ({
  profile_id: ID,
  carried_out_at: '2026-12-23T10:00:00Z',
  lessons_cancelled: 1,
  external_copies: { calendar_event_ids: ['ev1'], infakt_client_id: 'inf' },
  checked_items: [],
  finished_at: null,
  admin: [{ full_name: 'Admin Person' }],
  updated_at: '2026-12-23T10:00:00.123456+00:00',
  ...over,
});

beforeEach(() => jest.clearAllMocks());

describe('outcome parsing', () => {
  it('reads a stored row, with the admin as an array or an object', () => {
    expect(outcomeOf(row())).toMatchObject({ profileId: ID, carriedOutByName: 'Admin Person' });
    expect(outcomeOf(row({ admin: { full_name: 'B' } }))?.carriedOutByName).toBe('B');
    expect(outcomeOf(row({ admin: null }))?.carriedOutByName).toBeNull();
  });

  it('rejects something that is not a row', () => {
    expect(outcomeOf(null)).toBeNull();
    expect(outcomeOf({ profile_id: ID })).toBeNull();
    expect(outcomeOf('x')).toBeNull();
  });

  it('lists only the items that have copies, e-mails always last', () => {
    const copies = externalCopiesOf({ calendar_event_ids: ['ev'], avatar_url: 'u' });
    expect(checklistKeysOf(copies)).toEqual(['calendar', 'avatar', 'emails']);
    expect(checklistKeysOf(externalCopiesOf(null))).toEqual(['emails']);
    expect(knownChecklistKeys(['emails', 'x', 'calendar', 'emails'])).toEqual([
      'calendar',
      'emails',
    ]);
  });
});

describe('saveChecklist', () => {
  const tick = (key: 'calendar' | 'infakt' | 'emails', isChecked = true) =>
    ({ kind: 'tick', key, isChecked }) as const;
  const VERSION = '2026-12-23T10:00:00.123456+00:00';

  it('merges ONE tick into the row just read and writes only if it is unchanged', async () => {
    const { make, calls } = fakeDb([
      { data: row({ checked_items: ['calendar', 'infakt'] }) },
      { data: row({ checked_items: ['calendar', 'infakt', 'emails'] }) },
    ]);
    const saved = await saveChecklist(make, ID, tick('emails'));
    expect(saved).toMatchObject({
      outcome: { checkedItems: ['calendar', 'infakt', 'emails'], finishedAt: null },
    });
    expect(calls).toContain('update([{"checked_items":["calendar","infakt","emails"]}])');
    expect(calls).toContain(`eq(["updated_at","${VERSION}"])`);
    expect(calls).toContain('is(["finished_at",null])');
    expect(logInfo).not.toHaveBeenCalled();
  });

  it('a stale screen cannot wipe earlier ticks: reopened, one more tick keeps them', async () => {
    // The screen still shows nothing ticked; the row has two ticks already.
    const { make, calls } = fakeDb([
      { data: row({ checked_items: ['calendar', 'infakt'] }) },
      { data: row({ checked_items: ['calendar', 'infakt', 'emails'] }) },
    ]);
    await saveChecklist(make, ID, tick('emails'));
    const update = calls.find((c) => c.startsWith('update('))!;
    expect(update).toContain('"calendar","infakt","emails"');
  });

  it('unticks one key and leaves the others', async () => {
    const { make, calls } = fakeDb([
      { data: row({ checked_items: ['calendar', 'infakt'] }) },
      { data: row({ checked_items: ['infakt'] }) },
    ]);
    await saveChecklist(make, ID, tick('calendar', false));
    expect(calls).toContain('update([{"checked_items":["infakt"]}])');
  });

  it('refuses to finish before every present item is ticked in the stored row', async () => {
    const { make, calls } = fakeDb([{ data: row({ checked_items: ['calendar', 'emails'] }) }]);
    expect(await saveChecklist(make, ID, { kind: 'finish' })).toEqual({ error: 'not_complete' });
    expect(calls.some((c) => c.startsWith('update('))).toBe(false);
  });

  it('finishes: the outside ids are emptied and the finish is logged with the id only', async () => {
    const finished = row({
      external_copies: {},
      checked_items: ['calendar', 'infakt', 'emails'],
      finished_at: '2026-12-24T09:00:00Z',
    });
    const { make, calls } = fakeDb([
      { data: row({ checked_items: ['emails', 'infakt', 'calendar'] }) },
      { data: finished },
    ]);
    const saved = await saveChecklist(make, ID, { kind: 'finish' });
    expect(saved).toMatchObject({ outcome: { finishedAt: '2026-12-24T09:00:00Z' } });
    const update = calls.find((c) => c.startsWith('update('))!;
    expect(update).toContain('"checked_items":["calendar","infakt","emails"]');
    expect(update).toContain('"external_copies":{}');
    expect(calls).toContain(`eq(["updated_at","${VERSION}"])`);
    expect(logInfo).toHaveBeenCalledWith('Deletion checklist finished', { profileId: ID });
  });

  it.each([
    ['no row', { data: null }],
    ['a finished row', { data: row({ finished_at: '2026-12-24T09:00:00Z' }) }],
    ['a row without its version', { data: row({ updated_at: null }) }],
  ])('reports not_found for %s', async (_what, result) => {
    const { make } = fakeDb([result as Result]);
    expect(await saveChecklist(make, ID, tick('emails'))).toEqual({ error: 'not_found' });
  });

  it.each([
    ['the read fails', [{ error: { code: '42501' } }]],
    ['the update fails', [{ data: row() }, { error: { code: '42501' } }]],
    ['the row changed since the read (another admin)', [{ data: row() }, { data: null }]],
  ])('reports failed and logs when %s', async (_what, results) => {
    const { make } = fakeDb(results as Result[]);
    expect(await saveChecklist(make, ID, tick('emails'))).toEqual({ error: 'failed' });
    expect(logError).toHaveBeenCalled();
  });
});
