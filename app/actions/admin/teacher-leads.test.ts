/**
 * @jest-environment node
 *
 * Only the paths that never reach the database. Updating a lead (admin allowed,
 * teacher/student refused, nothing updated) runs against the real dev stack in
 * lib/testing/rls/__tests__/teacher-leads.rls.test.ts.
 */
import { revalidatePath } from 'next/cache';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { logger } from '@/lib/logger';
import { createServerClient } from '@supabase/ssr';

import { setTeacherLeadReplied } from './teacher-leads';

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));
jest.mock('@supabase/ssr', () => ({ createServerClient: jest.fn() }));
jest.mock('next/headers', () => ({
  cookies: jest
    .fn()
    .mockResolvedValue({ get: jest.fn(), getAll: jest.fn(() => []), set: jest.fn() }),
}));

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = 'http://localhost:1';
  process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = 'anon';
});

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

  describe('with an admin session', () => {
    function fakeUpdate(result: { data: unknown; error: { message: string } | null }) {
      const select = jest.fn().mockResolvedValue(result);
      const eq = jest.fn(() => ({ select }));
      const update = jest.fn(() => ({ eq }));
      const from = jest.fn(() => ({ update }));
      (createServerClient as jest.Mock).mockReturnValue({ from });
      return { from, update, eq };
    }

    beforeEach(() => {
      (getUserWithRolesSSR as jest.Mock).mockResolvedValue({ isAdmin: true, isDevelopment: false });
    });
    afterEach(() => jest.restoreAllMocks());

    it('marks a lead contacted and revalidates the list', async () => {
      const { from, update, eq } = fakeUpdate({ data: [{ id: LEAD_ID }], error: null });
      await expect(setTeacherLeadReplied({ id: LEAD_ID, isReplied: true })).resolves.toEqual({
        success: true,
      });
      expect(from).toHaveBeenCalledWith('teacher_leads');
      expect(update).toHaveBeenCalledWith({ status: 'contacted' });
      expect(eq).toHaveBeenCalledWith('id', LEAD_ID);
      expect(revalidatePath).toHaveBeenCalledWith('/dashboard/admin/teacher-leads');
    });

    it('puts a lead back to new', async () => {
      const { update } = fakeUpdate({ data: [{ id: LEAD_ID }], error: null });
      await setTeacherLeadReplied({ id: LEAD_ID, isReplied: false });
      expect(update).toHaveBeenCalledWith({ status: 'new' });
    });

    it('reports failed and logs when the update errors', async () => {
      fakeUpdate({ data: null, error: { message: 'boom' } });
      await expect(setTeacherLeadReplied({ id: LEAD_ID, isReplied: true })).resolves.toEqual({
        success: false,
        error: 'failed',
      });
      expect(logger.error).toHaveBeenCalled();
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('reports notFound when RLS filtered every row', async () => {
      fakeUpdate({ data: [], error: null });
      await expect(setTeacherLeadReplied({ id: LEAD_ID, isReplied: true })).resolves.toEqual({
        success: false,
        error: 'notFound',
      });
      expect(revalidatePath).not.toHaveBeenCalled();
    });

    it('refuses a demo account without writing', async () => {
      (getUserWithRolesSSR as jest.Mock).mockResolvedValue({ isAdmin: true, isDevelopment: true });
      await expect(setTeacherLeadReplied({ id: LEAD_ID, isReplied: true })).resolves.toMatchObject({
        success: false,
      });
      expect(createServerClient).not.toHaveBeenCalled();
    });
  });
});
