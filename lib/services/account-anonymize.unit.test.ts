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

import { anonymizeProfile } from './account-anonymize';

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };

function fakeDb(result: RpcResult) {
  const rpc = jest.fn().mockResolvedValue(result);
  return { db: { rpc } as unknown as SupabaseClient<Database>, rpc };
}

const ID = '11111111-1111-4111-8111-111111111111';
const refused = (reason: string) => ({
  data: null,
  error: { code: 'P0001', message: `anonymize_account: ${reason}` },
});

beforeEach(() => jest.clearAllMocks());

const ADMIN = '22222222-2222-4222-8222-222222222222';
const row = (over: Record<string, unknown> = {}) => ({
  id: 'row-1',
  profile_id: ID,
  carried_out_by: ADMIN,
  carried_out_at: '2026-12-23T10:00:00Z',
  lessons_cancelled: 3,
  external_copies: {
    avatar_url: 'https://files.example/a.png',
    calendar_event_ids: ['ev1', 'ev2', 7],
    calcom_booking_ids: ['bk1'],
    infakt_client_id: 'inf-9',
    transcript_external_ids: [],
    drive_file_ids: ['dr1'],
  },
  checked_items: [],
  finished_at: null,
  ...over,
});
const OUTCOME = {
  profileId: ID,
  carriedOutByName: null,
  carriedOutAt: '2026-12-23T10:00:00Z',
  lessonsCancelled: 3,
  externalCopies: {
    avatarUrl: 'https://files.example/a.png',
    calendarEventIds: ['ev1', 'ev2'],
    calcomBookingIds: ['bk1'],
    infaktClientId: 'inf-9',
    transcriptExternalIds: [],
    driveFileIds: ['dr1'],
  },
  checkedItems: [],
  finishedAt: null,
};

describe('anonymizeProfile', () => {
  it('calls the recording wrapper with the profile and the admin, and maps the stored row', async () => {
    const { db, rpc } = fakeDb({
      data: { status: 'anonymized', outcome: row() },
      error: null,
    });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({
      result: { status: 'anonymized', outcome: OUTCOME },
    });
    expect(rpc).toHaveBeenCalledWith('carry_out_account_deletion', {
      p_profile_id: ID,
      p_admin_id: ADMIN,
    });
    expect(logInfo).toHaveBeenCalledWith('Deletion request carried out', {
      profileId: ID,
      adminProfileId: ADMIN,
    });
  });

  it('fills missing copies and counts with empty values', async () => {
    const { db } = fakeDb({
      data: {
        status: 'anonymized',
        outcome: row({ external_copies: null, lessons_cancelled: null }),
      },
      error: null,
    });
    const out = await anonymizeProfile(db, ID, ADMIN);
    expect(out).toMatchObject({
      result: {
        outcome: {
          lessonsCancelled: 0,
          externalCopies: {
            avatarUrl: null,
            calendarEventIds: [],
            calcomBookingIds: [],
            infaktClientId: null,
            transcriptExternalIds: [],
            driveFileIds: [],
          },
        },
      },
    });
  });

  it('returns the stored checklist on a repeat, not an error', async () => {
    const { db } = fakeDb({
      data: { status: 'already_anonymized', outcome: row({ checked_items: ['calendar'] }) },
      error: null,
    });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({
      result: { status: 'already_anonymized', outcome: { ...OUTCOME, checkedItems: ['calendar'] } },
    });
    expect(logInfo).not.toHaveBeenCalled();
  });

  it('gives no outcome for a profile anonymised before records were kept', async () => {
    const { db } = fakeDb({ data: { status: 'already_anonymized', outcome: null }, error: null });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({
      result: { status: 'already_anonymized', outcome: null },
    });
  });

  it.each([
    'profile_not_found',
    'teacher_or_admin',
    'not_a_student',
    'no_deletion_request',
    'grace_period_not_over',
    'is_parent',
  ])('maps the refusal %s to its key', async (reason) => {
    const { db } = fakeDb(refused(reason));
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({ error: reason });
    expect(logError).not.toHaveBeenCalled();
  });

  it("maps the wrapper's not_an_admin to forbidden", async () => {
    const { db } = fakeDb({
      data: null,
      error: { code: 'P0001', message: 'carry_out_account_deletion: not_an_admin' },
    });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({ error: 'forbidden' });
  });

  it.each(['55P03', '57014'])('maps %s (lock wait / timeout) to busy', async (code) => {
    const { db } = fakeDb({ data: null, error: { code, message: 'canceling statement' } });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({ error: 'busy' });
  });

  it.each([
    ['an unknown refusal', { code: 'P0001', message: 'anonymize_account: something_new' }],
    ['a known reason without P0001', { code: 'XX000', message: 'anonymize_account: is_parent' }],
    ['another error', { code: '42501', message: 'permission denied for function' }],
    ['a transport error', { message: 'TypeError: fetch failed' }],
    ['an error without text', {}],
  ])('maps %s to failed and logs it', async (_what, error) => {
    const { db } = fakeDb({ data: null, error });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({ error: 'failed' });
    expect(logError).toHaveBeenCalled();
  });

  it('treats an unknown status as a failure', async () => {
    const { db } = fakeDb({ data: { status: 'weird' }, error: null });
    expect(await anonymizeProfile(db, ID, ADMIN)).toEqual({ error: 'failed' });
    const empty = fakeDb({ data: null, error: null });
    expect(await anonymizeProfile(empty.db, ID, ADMIN)).toEqual({ error: 'failed' });
  });
});
