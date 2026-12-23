import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

jest.mock('server-only', () => ({}));
const logError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...a: unknown[]) => logError(...a), info: jest.fn() }),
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

describe('anonymizeProfile', () => {
  it('calls anonymize_account with the profile id and maps a success', async () => {
    const { db, rpc } = fakeDb({
      data: {
        status: 'anonymized',
        lessons_cancelled: 3,
        external_copies: {
          avatar_url: 'https://files.example/a.png',
          calendar_event_ids: ['ev1', 'ev2', 7],
          calcom_booking_ids: ['bk1'],
          infakt_client_id: 'inf-9',
          transcript_external_ids: [],
          drive_file_ids: ['dr1'],
        },
      },
      error: null,
    });
    expect(await anonymizeProfile(db, ID)).toEqual({
      result: {
        status: 'anonymized',
        lessonsCancelled: 3,
        externalCopies: {
          avatarUrl: 'https://files.example/a.png',
          calendarEventIds: ['ev1', 'ev2'],
          calcomBookingIds: ['bk1'],
          infaktClientId: 'inf-9',
          transcriptExternalIds: [],
          driveFileIds: ['dr1'],
        },
      },
    });
    expect(rpc).toHaveBeenCalledWith('anonymize_account', { p_profile_id: ID });
  });

  it('fills missing copies and counts with empty values', async () => {
    const { db } = fakeDb({ data: { status: 'anonymized', external_copies: null }, error: null });
    expect(await anonymizeProfile(db, ID)).toEqual({
      result: {
        status: 'anonymized',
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
    });
  });

  it('reports a repeat as already done, not as an error', async () => {
    const { db } = fakeDb({ data: { status: 'already_anonymized', changed: false }, error: null });
    expect(await anonymizeProfile(db, ID)).toEqual({ result: { status: 'already_anonymized' } });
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
    expect(await anonymizeProfile(db, ID)).toEqual({ error: reason });
    expect(logError).not.toHaveBeenCalled();
  });

  it.each(['55P03', '57014'])('maps %s (lock wait / timeout) to busy', async (code) => {
    const { db } = fakeDb({ data: null, error: { code, message: 'canceling statement' } });
    expect(await anonymizeProfile(db, ID)).toEqual({ error: 'busy' });
  });

  it.each([
    ['an unknown refusal', { code: 'P0001', message: 'anonymize_account: something_new' }],
    ['another error', { code: '42501', message: 'permission denied for function' }],
    ['an error without text', {}],
  ])('maps %s to failed and logs it', async (_what, error) => {
    const { db } = fakeDb({ data: null, error });
    expect(await anonymizeProfile(db, ID)).toEqual({ error: 'failed' });
    expect(logError).toHaveBeenCalled();
  });

  it('treats an unknown status as a failure', async () => {
    const { db } = fakeDb({ data: { status: 'weird' }, error: null });
    expect(await anonymizeProfile(db, ID)).toEqual({ error: 'failed' });
    const empty = fakeDb({ data: null, error: null });
    expect(await anonymizeProfile(empty.db, ID)).toEqual({ error: 'failed' });
  });
});
