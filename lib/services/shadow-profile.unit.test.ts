/**
 * shadow-profile: a new shadow student is linked to the teacher who created
 * it, and rolled back when the link fails; an address already in use is
 * refused without touching the existing profile.
 */
jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/import-utils', () => ({ createShadowStudent: jest.fn() }));
jest.mock('@/lib/services/profile-email-lookup', () => ({
  findProfileByEmail: jest.fn(),
  normalizeEmail: (value: string) => value.trim().toLowerCase(),
}));
jest.mock('@/lib/services/teacher-students', () => ({ linkStudentToTeacher: jest.fn() }));
const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({
  createLogger: () => ({ error: (...args: unknown[]) => mockLogError(...args) }),
}));

import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createShadowStudent } from '@/lib/services/import-utils';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { linkStudentToTeacher } from '@/lib/services/teacher-students';
import {
  SHADOW_ADDRESS_TAKEN,
  SHADOW_LINK_FAILED,
  createShadowProfileFor,
  linkNewShadowOrRollBack,
} from './shadow-profile';

const TEACHER = 'teacher-1';
const SHADOW = 'shadow-1';

function adminClient(deleteError: unknown = null) {
  const is = jest.fn().mockResolvedValue({ error: deleteError });
  const eq = jest.fn(() => ({ is }));
  const del = jest.fn(() => ({ eq }));
  const client = { from: jest.fn(() => ({ delete: del })) };
  return { client: client as unknown as SupabaseClient<Database>, eq, is };
}

beforeEach(() => {
  jest.clearAllMocks();
  (findProfileByEmail as jest.Mock).mockResolvedValue(null);
  (createShadowStudent as jest.Mock).mockResolvedValue({ success: true, profileId: SHADOW });
  (linkStudentToTeacher as jest.Mock).mockResolvedValue({ error: null });
});

describe('linkNewShadowOrRollBack', () => {
  it('links the new profile and keeps it', async () => {
    const admin = adminClient();
    expect(await linkNewShadowOrRollBack(admin.client, TEACHER, SHADOW)).toBe(true);
    expect(admin.client.from).not.toHaveBeenCalled();
  });

  it('deletes only the account-less profile it created when the link fails', async () => {
    (linkStudentToTeacher as jest.Mock).mockResolvedValue({ error: { message: 'x' } });
    const admin = adminClient();
    expect(await linkNewShadowOrRollBack(admin.client, TEACHER, SHADOW)).toBe(false);
    expect(admin.eq).toHaveBeenCalledWith('id', SHADOW);
    expect(admin.is).toHaveBeenCalledWith('user_id', null);
  });

  it('logs a rollback that failed', async () => {
    (linkStudentToTeacher as jest.Mock).mockResolvedValue({ error: { message: 'x' } });
    const admin = adminClient({ message: 'delete failed' });
    expect(await linkNewShadowOrRollBack(admin.client, TEACHER, SHADOW)).toBe(false);
    expect(mockLogError).toHaveBeenCalledWith(
      'Could not roll back the unlinked shadow profile',
      expect.objectContaining({ profileId: SHADOW })
    );
  });
});

describe('createShadowProfileFor', () => {
  const teacher = { profileId: TEACHER, isTeacher: true };

  it("creates a teacher's student and links it", async () => {
    const admin = adminClient();
    expect(await createShadowProfileFor(admin.client, teacher, ' Ada@Example.com ')).toBe(SHADOW);
    expect(linkStudentToTeacher).toHaveBeenCalledWith(admin.client, TEACHER, SHADOW);
  });

  it('does not link for an admin who does not teach', async () => {
    const admin = adminClient();
    const creator = { profileId: TEACHER, isTeacher: false };
    expect(await createShadowProfileFor(admin.client, creator, 'ada@example.com')).toBe(SHADOW);
    expect(linkStudentToTeacher).not.toHaveBeenCalled();
  });

  it('refuses an empty address and an address in use, creating nothing', async () => {
    const admin = adminClient();
    await expect(createShadowProfileFor(admin.client, teacher, '  ')).rejects.toThrow(
      'An email address is required'
    );
    (findProfileByEmail as jest.Mock).mockResolvedValue({ id: 'existing' });
    await expect(createShadowProfileFor(admin.client, teacher, 'ada@example.com')).rejects.toThrow(
      SHADOW_ADDRESS_TAKEN
    );
    expect(createShadowStudent).not.toHaveBeenCalled();
  });

  it('reports a failed creation and a failed link', async () => {
    const admin = adminClient();
    (createShadowStudent as jest.Mock).mockResolvedValueOnce({ success: false });
    await expect(createShadowProfileFor(admin.client, teacher, 'ada@example.com')).rejects.toThrow(
      'Failed to create the student profile: unknown error'
    );
    (linkStudentToTeacher as jest.Mock).mockResolvedValue({ error: { message: 'x' } });
    await expect(createShadowProfileFor(admin.client, teacher, 'ada@example.com')).rejects.toThrow(
      SHADOW_LINK_FAILED
    );
  });
});
