/**
 * @jest-environment node
 *
 * Only the paths that never reach the database. Updating a lead (admin allowed,
 * teacher/student refused, nothing updated) runs against the real dev stack in
 * lib/testing/rls/__tests__/teacher-leads.rls.test.ts.
 */
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

import { setTeacherLeadReplied } from './teacher-leads';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));

const LEAD_ID = '00000000-0000-4000-8000-000000000001';

describe('setTeacherLeadReplied', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rejects malformed input before touching the session', async () => {
    await expect(setTeacherLeadReplied({ id: 'not-a-uuid', isReplied: true })).resolves.toEqual({
      success: false,
      error: 'invalid',
    });
    await expect(setTeacherLeadReplied(null)).resolves.toMatchObject({ success: false });
    expect(getUserWithRolesSSR).not.toHaveBeenCalled();
  });

  it('refuses a non-admin before any write', async () => {
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({ isAdmin: false, isDevelopment: false });
    await expect(setTeacherLeadReplied({ id: LEAD_ID, isReplied: true })).resolves.toEqual({
      success: false,
      error: 'forbidden',
    });
  });
});
