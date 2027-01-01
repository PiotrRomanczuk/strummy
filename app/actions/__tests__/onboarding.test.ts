/**
 * saveOnboarding — the role-assignment boundary.
 *
 * Onboarding is the only place a user picks their own role, so it must only
 * work for an account that has no role yet (admin, teacher, student and parent
 * all count). Everything else (preferences, teacher settings) is incidental.
 *
 * @see app/actions/onboarding.ts
 */

import { saveOnboarding } from '../onboarding';
import type { OnboardingSavePayload } from '@/types/onboarding';

const mockSession = jest.fn();
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: () => mockSession(),
}));

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

jest.mock('@/lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
  generateRequestId: () => 'req-1',
  runWithRequestContext: (_ctx: unknown, fn: () => unknown) => fn(),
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
const mockInsertSingle = jest.fn();
const mockInsert = jest.fn(() => ({ select: () => ({ single: mockInsertSingle }) }));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({
    from: jest.fn(() => ({
      select: jest.fn(() => ({ eq: jest.fn(() => ({ maybeSingle: mockMaybeSingle })) })),
      update: mockUpdate,
      upsert: mockUpsert,
      insert: mockInsert,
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

const studentPayload: OnboardingSavePayload = {
  role: 'student',
  student: { skillLevel: 'novice', goals: ['jam'], dailyGoalMinutes: 20, guitars: [] },
};

const authedUser = { id: 'auth-1', email: 'm@example.com', user_metadata: {} };

type Flags = Partial<{
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isParent: boolean;
}>;

/** The session the shared gate sees: a profile `profile-1` holding exactly these roles. */
const signInWith = (flags: Flags = {}) =>
  mockSession.mockResolvedValue({
    user: authedUser,
    profileId: 'profile-1',
    isAdmin: false,
    isTeacher: false,
    isStudent: false,
    isParent: false,
    isDevelopment: false,
    ...flags,
  });

const profileState = (
  state: Partial<{ onboarding_completed: boolean; skill_level: string }> = {}
) =>
  mockMaybeSingle.mockResolvedValue({
    data: { onboarding_completed: false, skill_level: null, ...state },
    error: null,
  });

const lastWrite = () => (mockUpdate.mock.calls[0] as unknown[])[0] as Record<string, unknown>;

beforeEach(() => {
  jest.clearAllMocks();
  signInWith();
  profileState();
  mockGetUser.mockResolvedValue({ data: { user: authedUser }, error: null });
  mockUpdateEq.mockResolvedValue({ error: null });
});

describe('saveOnboarding', () => {
  it('rejects an unauthenticated caller', async () => {
    mockSession.mockResolvedValue({ user: null, profileId: '' });
    mockGetUser.mockResolvedValue({ data: { user: null }, error: { message: 'no session' } });
    await expect(saveOnboarding(teacherPayload)).resolves.toEqual({ error: 'Unauthorized' });
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockInsert).not.toHaveBeenCalled();
  });

  describe('input validation', () => {
    const invalid: [string, unknown][] = [
      ['an unknown role', { role: 'admin' }],
      ['a missing role', {}],
      [
        'a skill level outside the list',
        { ...studentPayload, student: { ...studentPayload.student, skillLevel: 'god' } },
      ],
      [
        'goals that are not strings',
        { ...studentPayload, student: { ...studentPayload.student, goals: [1] } },
      ],
      [
        'a non-numeric daily goal',
        { ...studentPayload, student: { ...studentPayload.student, dailyGoalMinutes: '20' } },
      ],
      [
        'an oversized studio name',
        { ...teacherPayload, teacher: { ...teacherPayload.teacher, studioName: 'x'.repeat(201) } },
      ],
      ['a non-object payload', 'teacher'],
    ];

    it.each(invalid)('refuses %s without a database call', async (_name, payload) => {
      const result = await saveOnboarding(payload as OnboardingSavePayload);
      expect(result).toEqual({ error: 'Invalid onboarding data' });
      expect(mockSession).not.toHaveBeenCalled();
      expect(mockMaybeSingle).not.toHaveBeenCalled();
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockInsert).not.toHaveBeenCalled();
      expect(mockUpsert).not.toHaveBeenCalled();
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('lets a valid payload through', async () => {
      await expect(saveOnboarding(studentPayload)).resolves.toEqual({ ok: true });
      await expect(saveOnboarding(teacherPayload)).resolves.toEqual({
        ok: true,
        pendingApproval: true,
      });
    });
  });

  it('refuses a demo account while demo writes are off', async () => {
    signInWith({ isDevelopment: true } as Flags);
    const result = await saveOnboarding(studentPayload);
    expect(result).toHaveProperty('error');
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it.each([
    ['student', { isStudent: true }, { onboarding_completed: true }],
    ['teacher', { isTeacher: true }, { onboarding_completed: true }],
    ['admin', { isAdmin: true }, { onboarding_completed: false }],
    ['parent', { isParent: true }, { onboarding_completed: false }],
    ['parent and student', { isParent: true, isStudent: true }, { onboarding_completed: false }],
  ])(
    'refuses to change the role of an account that is already a %s',
    async (_role, flags, state) => {
      signInWith(flags);
      profileState(state);

      for (const payload of [teacherPayload, studentPayload]) {
        const result = await saveOnboarding(payload);
        expect(result).toEqual({ error: 'Onboarding is already complete for this account' });
      }
      expect(mockUpdate).not.toHaveBeenCalled();
      expect(mockUpsert).not.toHaveBeenCalled();
    }
  );

  it('refuses a teacher request from an invited student who has not onboarded', async () => {
    signInWith({ isStudent: true });
    const result = await saveOnboarding(teacherPayload);
    expect(result).toEqual({ error: 'Onboarding is already complete for this account' });
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('lets an invited student save the journey once without touching the role flags', async () => {
    signInWith({ isStudent: true });
    const result = await saveOnboarding(studentPayload);
    expect(result).toEqual({ ok: true });
    const written = lastWrite();
    expect(written).toMatchObject({ skill_level: 'novice', onboarding_completed: true });
    expect(written).not.toHaveProperty('is_teacher');
    expect(written).not.toHaveProperty('is_student');
    // An invited student has no name metadata — the name already on the profile must survive.
    expect(written).not.toHaveProperty('first_name');
    expect(written).not.toHaveProperty('last_name');
    expect(mockUpsert).toHaveBeenCalled();
  });

  it('refuses a second save from the same student: onboarding runs once and writes nothing', async () => {
    signInWith({ isStudent: true });
    await expect(saveOnboarding(studentPayload)).resolves.toEqual({ ok: true });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);

    // The first save marked the profile done; the same student calls again.
    profileState({ onboarding_completed: true, skill_level: 'novice' });
    await expect(
      saveOnboarding({
        ...studentPayload,
        student: { ...studentPayload.student!, skillLevel: 'advanced' },
      })
    ).resolves.toEqual({ error: 'Onboarding is already complete for this account' });
    await expect(saveOnboarding(teacherPayload)).resolves.toEqual({
      error: 'Onboarding is already complete for this account',
    });
    expect(mockUpdate).toHaveBeenCalledTimes(1);
    expect(mockUpsert).toHaveBeenCalledTimes(1);
    expect(mockInsert).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('writes names that the sign-up form put in the auth metadata', async () => {
    signInWith();
    mockSession.mockResolvedValue({
      ...(await mockSession()),
      user: { ...authedUser, user_metadata: { first_name: ' Ola ', last_name: '' } },
    });
    await saveOnboarding(teacherPayload);
    const written = lastWrite();
    expect(written).toMatchObject({ first_name: 'Ola' });
    expect(written).not.toHaveProperty('last_name');
  });

  // 1490: anyone with an auth account (GoTrue sign-up, Google) reaches this
  // action. "I teach" must never grant the teacher role.
  it('never grants the teacher role: a role-less account files a request and stays pending', async () => {
    const result = await saveOnboarding(teacherPayload);

    expect(result).toEqual({ ok: true, pendingApproval: true });
    const written = lastWrite();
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
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'too many submissions' },
    } as never);
    await expect(saveOnboarding(teacherPayload)).resolves.toEqual({
      ok: true,
      pendingApproval: true,
    });
    expect(lastWrite().is_teacher).toBe(false);
  });

  it('lets a new account without a role choose the student role', async () => {
    const result = await saveOnboarding(studentPayload);
    expect(result).toEqual({ ok: true });
    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ is_student: true, is_teacher: false, skill_level: 'novice' })
    );
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('gives a signed-in account with no profile row a profile, then onboards it', async () => {
    mockSession.mockResolvedValue({ user: null, profileId: '' });
    mockInsertSingle.mockResolvedValue({ data: { id: 'profile-new' }, error: null });

    const result = await saveOnboarding(studentPayload);

    expect(result).toEqual({ ok: true });
    expect(mockInsert).toHaveBeenCalledWith(expect.objectContaining({ user_id: 'auth-1' }));
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'profile-new');
  });

  // 1495: the level the teacher (or Cal.com) stored survives an unchanged answer.
  describe('skill level', () => {
    const journey = (skillLevel: 'intermediate' | 'advanced') => ({
      role: 'student' as const,
      student: { skillLevel, goals: ['classics'], dailyGoalMinutes: 15, guitars: [] },
    });

    beforeEach(() => {
      signInWith({ isStudent: true });
      profileState({ skill_level: 'intermediate' });
    });

    it('does not rewrite the stored level when the student keeps it', async () => {
      await saveOnboarding(journey('intermediate'));
      const written = lastWrite();
      expect(written).not.toHaveProperty('skill_level');
      expect(written).toMatchObject({ onboarding_completed: true });
    });

    it('writes the level when the student picks a different one', async () => {
      await saveOnboarding(journey('advanced'));
      expect(lastWrite()).toMatchObject({ skill_level: 'advanced' });
    });
  });
});
