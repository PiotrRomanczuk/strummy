/**
 * saveOnboarding — the role-assignment boundary.
 *
 * Onboarding is the only place a user picks their own role, so it must only
 * work for a profile that has no role yet. Everything else (preferences,
 * teacher settings) is incidental here.
 *
 * @see app/actions/onboarding.ts
 */

import { saveOnboarding } from '../onboarding';
import type { OnboardingSavePayload } from '@/types/onboarding';

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn(() => Promise.resolve({ isDevelopment: false })),
}));

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

const mockGetUser = jest.fn();
const mockRpc = jest.fn(() => Promise.resolve({ data: 'lead-1', error: null }));
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve({ auth: { getUser: mockGetUser }, rpc: mockRpc })),
}));

const mockMaybeSingle = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn(() => ({ eq: mockUpdateEq }));
const mockUpsert = jest.fn(() => Promise.resolve({ error: null }));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({
    from: jest.fn(() => ({
      select: jest.fn(() => ({ eq: jest.fn(() => ({ maybeSingle: mockMaybeSingle })) })),
      update: mockUpdate,
      upsert: mockUpsert,
    })),
  })),
}));

const teacherPayload: OnboardingSavePayload = {
  role: 'teacher',
  teacher: {
    displayName: 'Mallory',
    instrument: 'Guitar',
    yearsExperience: '3',
    studioName: '',
    tagline: '',
    city: '',
    timezone: 'Europe/Warsaw',
    teaches: [],
    defaultLessonMinutes: 45,
    guitars: [],
  },
};

const authedUser = { id: 'auth-1', email: 'm@example.com', user_metadata: {} };

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser.mockResolvedValue({ data: { user: authedUser }, error: null });
  mockUpdateEq.mockResolvedValue({ error: null });
});

describe('saveOnboarding', () => {
  it('rejects an unauthenticated caller', async () => {
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    await expect(saveOnboarding(teacherPayload)).resolves.toEqual({ error: 'Unauthorized' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each([
    [
      'student',
      { is_student: true, is_teacher: false, is_admin: false, onboarding_completed: true },
    ],
    [
      'teacher',
      { is_student: false, is_teacher: true, is_admin: false, onboarding_completed: true },
    ],
    [
      'admin',
      { is_student: false, is_teacher: false, is_admin: true, onboarding_completed: false },
    ],
  ])('refuses to change the role of a profile that is already a %s', async (_role, flags) => {
    mockMaybeSingle.mockResolvedValue({ data: { id: 'profile-1', ...flags }, error: null });

    const result = await saveOnboarding(teacherPayload);

    expect(result).toEqual({ error: 'Onboarding is already complete for this account' });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockUpsert).not.toHaveBeenCalled();
  });

  it('refuses a teacher request from an invited student who has not onboarded', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'profile-1',
        is_student: true,
        is_teacher: false,
        is_admin: false,
        onboarding_completed: false,
      },
      error: null,
    });
    const result = await saveOnboarding(teacherPayload);
    expect(result).toEqual({ error: 'Onboarding is already complete for this account' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('lets an invited student save the journey once without touching the role flags', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'profile-1',
        is_student: true,
        is_teacher: false,
        is_admin: false,
        onboarding_completed: false,
      },
      error: null,
    });
    const result = await saveOnboarding({
      role: 'student',
      student: { skillLevel: 'novice', goals: ['classics'], dailyGoalMinutes: 15, guitars: [] },
    });
    expect(result).toEqual({ ok: true });
    const written = (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(written).toMatchObject({ skill_level: 'novice', onboarding_completed: true });
    expect(written).not.toHaveProperty('is_teacher');
    expect(written).not.toHaveProperty('is_student');
    // An invited student has no name metadata — the name already on the profile must survive.
    expect(written).not.toHaveProperty('first_name');
    expect(written).not.toHaveProperty('last_name');
    expect(mockUpsert).toHaveBeenCalled();
  });

  it('writes names that the sign-up form put in the auth metadata', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: { ...authedUser, user_metadata: { first_name: ' Ola ', last_name: '' } } },
      error: null,
    });
    mockMaybeSingle.mockResolvedValue({
      data: {
        id: 'profile-1',
        is_student: false,
        is_teacher: false,
        is_admin: false,
        onboarding_completed: false,
      },
      error: null,
    });
    await saveOnboarding(teacherPayload);
    const written = (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(written).toMatchObject({ first_name: 'Ola' });
    expect(written).not.toHaveProperty('last_name');
  });

  const roleLess = {
    id: 'profile-1',
    is_student: false,
    is_teacher: false,
    is_admin: false,
    onboarding_completed: false,
    skill_level: null,
  };

  // 1490: anyone with an auth account (GoTrue sign-up, Google) reaches this
  // action. "I teach" must never grant the teacher role.
  it('never grants the teacher role: a role-less account files a request and stays pending', async () => {
    mockMaybeSingle.mockResolvedValue({ data: roleLess, error: null });

    const result = await saveOnboarding(teacherPayload);

    expect(result).toEqual({ ok: true, pendingApproval: true });
    const written = (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(written).toMatchObject({
      is_teacher: false,
      is_student: false,
      onboarding_completed: true,
    });
    expect(written).not.toHaveProperty('is_admin');
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'profile-1');
    expect(mockRpc).toHaveBeenCalledWith(
      'submit_teacher_lead',
      expect.objectContaining({ p_email: 'm@example.com', p_source: 'onboarding' })
    );
    // Studio answers are kept for the admin who approves the request.
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({ profile_id: 'profile-1', display_name: 'Mallory' }),
      { onConflict: 'profile_id' }
    );
  });

  it('still completes when the teacher request cannot be filed', async () => {
    mockMaybeSingle.mockResolvedValue({ data: roleLess, error: null });
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'too many submissions' },
    } as never);
    await expect(saveOnboarding(teacherPayload)).resolves.toEqual({
      ok: true,
      pendingApproval: true,
    });
    const written = (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
    expect(written.is_teacher).toBe(false);
  });

  it('lets a role-less account choose the student role', async () => {
    mockMaybeSingle.mockResolvedValue({ data: roleLess, error: null });
    const result = await saveOnboarding({
      role: 'student',
      student: { skillLevel: 'novice', goals: ['jam'], dailyGoalMinutes: 20, guitars: [] },
    });
    expect(result).toEqual({ ok: true });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ is_student: true, is_teacher: false, skill_level: 'novice' })
    );
    expect(mockRpc).not.toHaveBeenCalled();
  });

  // 1495: the level the teacher (or Cal.com) stored survives an unchanged answer.
  describe('skill level', () => {
    const invited = {
      ...roleLess,
      is_student: true,
      skill_level: 'intermediate',
    };
    const journey = (skillLevel: 'intermediate' | 'advanced') => ({
      role: 'student' as const,
      student: { skillLevel, goals: ['classics'], dailyGoalMinutes: 15, guitars: [] },
    });

    it('does not rewrite the stored level when the student keeps it', async () => {
      mockMaybeSingle.mockResolvedValue({ data: invited, error: null });
      await saveOnboarding(journey('intermediate'));
      const written = (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
      expect(written).not.toHaveProperty('skill_level');
      expect(written).toMatchObject({ onboarding_completed: true });
    });

    it('writes the level when the student picks a different one', async () => {
      mockMaybeSingle.mockResolvedValue({ data: invited, error: null });
      await saveOnboarding(journey('advanced'));
      const written = (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
      expect(written).toMatchObject({ skill_level: 'advanced' });
    });
  });
});
