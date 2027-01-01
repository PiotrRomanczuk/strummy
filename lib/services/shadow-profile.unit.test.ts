import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createShadowStudent } from '@/lib/services/import-utils';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { linkStudentToTeacher } from '@/lib/services/teacher-students';
import {
  createShadowProfileFor,
  linkNewShadowOrRollBack,
  SHADOW_ADDRESS_TAKEN,
  SHADOW_LINK_FAILED,
} from './shadow-profile';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/import-utils', () => ({ createShadowStudent: jest.fn() }));
jest.mock('@/lib/services/teacher-students', () => ({ linkStudentToTeacher: jest.fn() }));
jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...a: unknown[]) => mockLogError(...a) }),
}));

const mockCreate = createShadowStudent as jest.Mock;
const mockFind = findProfileByEmail as jest.Mock;
const mockLink = linkStudentToTeacher as jest.Mock;

/** Admin client whose delete chain records the filters and resolves with `error`. */
function adminWithDelete(error: unknown = null) {
  const is = jest.fn(() => Promise.resolve({ error }));
  const eq = jest.fn(() => ({ is }));
  const del = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ delete: del }));
  return { admin: { from } as unknown as SupabaseClient<Database>, from, eq, is };
}

const teacher = { profileId: 'teacher-1', isTeacher: true };

beforeEach(() => {
  jest.clearAllMocks();
  mockFind.mockResolvedValue(null);
  mockCreate.mockResolvedValue({ success: true, profileId: 'new-1' });
  mockLink.mockResolvedValue({ error: null });
});

describe('createShadowProfileFor', () => {
  it.each(['', '   '])('refuses a blank address (%j) before touching the database', async (v) => {
    const { admin } = adminWithDelete();
    await expect(createShadowProfileFor(admin, teacher, v)).rejects.toThrow(
      'An email address is required'
    );
    expect(mockFind).not.toHaveBeenCalled();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('refuses an address a profile already holds and creates nothing', async () => {
    mockFind.mockResolvedValue({ id: 'someone' });
    const { admin } = adminWithDelete();

    await expect(createShadowProfileFor(admin, teacher, 'Ola@Example.com')).rejects.toThrow(
      SHADOW_ADDRESS_TAKEN
    );
    expect(mockFind).toHaveBeenCalledWith(admin, 'ola@example.com');
    expect(mockCreate).not.toHaveBeenCalled();
    expect(mockLink).not.toHaveBeenCalled();
  });

  it('creates the shadow under the local part of the address and links a teacher', async () => {
    const { admin } = adminWithDelete();

    const id = await createShadowProfileFor(admin, teacher, ' Ola.Nowak@Example.com ');

    expect(id).toBe('new-1');
    expect(mockCreate).toHaveBeenCalledWith('ola.nowak@example.com', 'ola.nowak', '', admin);
    expect(mockLink).toHaveBeenCalledWith(admin, 'teacher-1', 'new-1');
  });

  it('creates no link for an admin who is not a teacher', async () => {
    const { admin } = adminWithDelete();

    const id = await createShadowProfileFor(
      admin,
      { profileId: 'admin-1', isTeacher: false },
      'ola@example.com'
    );

    expect(id).toBe('new-1');
    expect(mockLink).not.toHaveBeenCalled();
  });

  it('reports fixed text when the profile could not be created', async () => {
    mockCreate.mockResolvedValue({ success: false, error: 'db text: duplicate key' });
    const { admin } = adminWithDelete();

    const err = await createShadowProfileFor(admin, teacher, 'ola@example.com').catch((e) => e);

    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe(SHADOW_LINK_FAILED);
    expect(mockLink).not.toHaveBeenCalled();
  });

  it('treats a success without a profile id as a failure', async () => {
    mockCreate.mockResolvedValue({ success: true });
    const { admin } = adminWithDelete();

    await expect(createShadowProfileFor(admin, teacher, 'ola@example.com')).rejects.toThrow(
      SHADOW_LINK_FAILED
    );
  });

  it('rolls the new profile back when the link fails, and reports fixed text', async () => {
    mockLink.mockResolvedValue({ error: { message: 'secret db detail' } });
    const { admin, from, eq, is } = adminWithDelete();

    const err = await createShadowProfileFor(admin, teacher, 'ola@example.com').catch((e) => e);

    expect(err.message).toBe(SHADOW_LINK_FAILED);
    expect(err.message).not.toContain('secret');
    expect(from).toHaveBeenCalledWith('profiles');
    expect(eq).toHaveBeenCalledWith('id', 'new-1');
    expect(is).toHaveBeenCalledWith('user_id', null);
    expect(mockLogError).toHaveBeenCalledTimes(1);
  });

  it('logs a failed rollback and still reports the creation as failed', async () => {
    mockLink.mockResolvedValue({ error: { message: 'link broke' } });
    const rollbackError = { message: 'delete refused' };
    const { admin } = adminWithDelete(rollbackError);

    await expect(createShadowProfileFor(admin, teacher, 'ola@example.com')).rejects.toThrow(
      SHADOW_LINK_FAILED
    );
    expect(mockLogError).toHaveBeenCalledWith('Could not roll back the unlinked shadow profile', {
      error: rollbackError,
      profileId: 'new-1',
    });
  });
});

describe('linkNewShadowOrRollBack', () => {
  it('links the new profile and keeps it', async () => {
    const { admin, from } = adminWithDelete();
    expect(await linkNewShadowOrRollBack(admin, 'teacher-1', 'new-1')).toBe(true);
    expect(from).not.toHaveBeenCalled();
  });

  it('deletes only the account-less profile it created when the link fails', async () => {
    mockLink.mockResolvedValue({ error: { message: 'x' } });
    const { admin, eq, is } = adminWithDelete();
    expect(await linkNewShadowOrRollBack(admin, 'teacher-1', 'new-1')).toBe(false);
    expect(eq).toHaveBeenCalledWith('id', 'new-1');
    expect(is).toHaveBeenCalledWith('user_id', null);
  });
});
