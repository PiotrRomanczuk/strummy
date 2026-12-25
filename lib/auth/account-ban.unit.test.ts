/**
 * @jest-environment node
 *
 * Failure paths of the ban/profile pair that the real auth server cannot be
 * made to take on demand. The working paths run in route.rls.test.ts.
 */
import { logger } from '@/lib/logger';
import {
  ANONYMIZED,
  BAN_FAILED,
  NOT_FOUND,
  SAVE_FAILED,
  saveWithAccountBan,
  UNBAN_FAILED,
} from './account-ban';

jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

const PROFILE_ID = 'profile-id';
const AUTH_ID = 'auth-id';
const failure = { message: 'internal detail' };
const profile = (is_active: boolean) => ({ data: { user_id: AUTH_ID, is_active }, error: null });

const readProfile = jest.fn();
const updateUserById = jest.fn();
const updateProfile = jest.fn();
const connect = jest.fn();
const save = (isActive: boolean | undefined) =>
  saveWithAccountBan(PROFILE_ID, isActive, updateProfile, connect);
const bans = () => updateUserById.mock.calls.map(([id, { ban_duration }]) => [id, ban_duration]);

beforeEach(() => {
  jest.resetAllMocks();
  const builder = { select: () => builder, eq: () => builder, maybeSingle: readProfile };
  connect.mockReturnValue({
    from: () => builder,
    auth: { admin: { updateUserById } },
  });
  readProfile.mockResolvedValue(profile(true));
  updateUserById.mockResolvedValue({ error: null });
  updateProfile.mockResolvedValue({ data: { id: PROFILE_ID }, error: null });
});

describe('saveWithAccountBan', () => {
  it('only runs the update when isActive does not change', async () => {
    const result = await save(undefined);
    expect(result).toEqual({ data: { id: PROFILE_ID }, error: null, status: 200 });
    expect(connect).not.toHaveBeenCalled();
  });

  it.each([
    ['no row', () => readProfile.mockResolvedValue({ data: null, error: null }), NOT_FOUND],
    ['an error', () => readProfile.mockResolvedValue({ data: null, error: failure }), SAVE_FAILED],
    ['an exception', () => readProfile.mockRejectedValue(new Error('network')), SAVE_FAILED],
  ])('changes nothing when reading the account ends in %s', async (_n, arrange, expected) => {
    arrange();
    expect(await save(false)).toEqual(expected);
    expect(updateUserById).not.toHaveBeenCalled();
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('does not touch the profile when the ban throws', async () => {
    updateUserById.mockRejectedValue(new Error('network'));
    expect(await save(false)).toEqual(BAN_FAILED);
    expect(updateProfile).not.toHaveBeenCalled();
  });

  it('keeps the ban when the update of a reactivation fails', async () => {
    updateProfile.mockResolvedValue({ data: null, error: failure });
    expect(await save(true)).toEqual(SAVE_FAILED);
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('answers 409 with fixed text when the database keeps an anonymised profile closed', async () => {
    updateProfile.mockResolvedValue({ data: null, error: { code: 'AN409', message: 'db text' } });
    const result = await save(true);
    expect(result).toEqual(ANONYMIZED);
    expect(result).toMatchObject({ status: 409 });
    expect(JSON.stringify(result)).not.toContain('db text');
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('reports a ban that could not be lifted', async () => {
    updateUserById.mockResolvedValue({ error: failure });
    expect(await save(true)).toEqual(UNBAN_FAILED);
  });
});

describe('saveWithAccountBan — the profile update of a deactivation fails', () => {
  const BAN = [AUTH_ID, '876000h'];
  const UNBAN = [AUTH_ID, 'none'];

  beforeEach(() => updateProfile.mockRejectedValue(new Error('response lost')));

  it('lifts the ban when the profile is still active', async () => {
    expect(await save(false)).toEqual(SAVE_FAILED);
    expect(bans()).toEqual([BAN, UNBAN]);
  });

  it('keeps the ban when the profile turns out to be inactive', async () => {
    readProfile.mockResolvedValueOnce(profile(true)).mockResolvedValueOnce(profile(false));
    expect(await save(false)).toEqual(SAVE_FAILED);
    expect(bans()).toEqual([BAN]);
  });

  it('keeps the ban when the profile cannot be read again, and logs whose it is', async () => {
    readProfile
      .mockResolvedValueOnce(profile(true))
      .mockResolvedValueOnce({ data: null, error: failure });
    expect(await save(false)).toEqual(SAVE_FAILED);
    expect(bans()).toEqual([BAN]);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('profile state unknown'),
      undefined,
      { profileId: PROFILE_ID }
    );
  });

  it('logs the profile id when the ban cannot be lifted', async () => {
    updateUserById.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: failure });
    expect(await save(false)).toEqual(SAVE_FAILED);
    expect(bans()).toEqual([BAN, UNBAN]);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('active but banned'),
      undefined,
      { profileId: PROFILE_ID }
    );
  });
});
