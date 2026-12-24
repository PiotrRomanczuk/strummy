/**
 * Who sees what on /onboarding, under real sessions: the page reads the
 * caller's own profile through RLS and sends them on.
 *
 *   - staff, a student who has answered and an invited parent go to the
 *     dashboard — a parent must never reach the role step;
 *   - an invited student gets the journey step only (`lockedRole`), starting
 *     from the level their teacher stored;
 *   - an account without a role gets the role step; once it asked to teach it
 *     waits for an admin.
 *
 * The invitee without a password is in lib/auth/password-pending.rls.test.tsx.
 * Only Next's navigation is faked.
 *
 * @see app/onboarding/page.tsx
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import type { ReactElement } from 'react';

import OnboardingPage from '@/app/onboarding/page';
import { Onboarding } from '@/components/onboarding';
import { OnboardingPending } from '@/components/onboarding/OnboardingPending';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsRunId,
  updateRow,
} from './index';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
}));

const NO_ROLE = {
  is_student: false,
  is_teacher: false,
  is_admin: false,
  is_parent: false,
  onboarding_completed: false,
  skill_level: null,
  full_name: null,
};

describeIfRls('/onboarding — who sees which step', () => {
  const service = createServiceClient();
  let account: Awaited<ReturnType<typeof createRlsUser>>;

  /** What the page answers: a redirect, or the screen inside its boundary. */
  const open = async (): Promise<string | ReactElement> => {
    try {
      const page = await OnboardingPage();
      return page.props.children.props.children as ReactElement;
    } catch (error) {
      return (error as Error).message;
    }
  };
  const openAs = async (flags: Record<string, unknown>) => {
    await updateRow(service, 'profiles', account.id, { ...NO_ROLE, ...flags });
    return open();
  };

  beforeAll(async () => {
    account = await createRlsUser(service, 'student', `onb-page-${rlsRunId()}`);
    await actAs(account);
  }, 60_000);

  afterAll(async () => {
    if (account) await service.auth.admin.deleteUser(account.userId);
  });

  it.each([
    ['a teacher', { is_teacher: true }],
    ['an admin', { is_admin: true }],
    ['a teacher who is a student too', { is_teacher: true, is_student: true }],
    ['a student who has answered', { is_student: true, onboarding_completed: true }],
    ['an invited parent', { is_parent: true }],
    ['an invited parent marked as done', { is_parent: true, onboarding_completed: true }],
  ])('%s goes to the dashboard', async (_who, flags) => {
    expect(await openAs(flags)).toBe('NEXT_REDIRECT /dashboard');
  });

  it.each(['beginner', 'novice', 'intermediate', 'advanced'])(
    'an invited student answers the journey step only, from the stored level %s',
    async (level) => {
      const screen = await openAs({ is_student: true, skill_level: level, full_name: 'Żaneta Ćwik' });
      expect(screen).toMatchObject({
        type: Onboarding,
        props: { firstName: 'Żaneta', lockedRole: 'student', initialSkillLevel: level },
      });
    }
  );

  it('an invited student without a stored level starts from the default of the wizard', async () => {
    expect(await openAs({ is_student: true })).toMatchObject({
      type: Onboarding,
      props: { lockedRole: 'student', initialSkillLevel: undefined, firstName: undefined },
    });
  });

  it('a parent who also takes lessons answers as a student', async () => {
    expect(await openAs({ is_student: true, is_parent: true })).toMatchObject({
      type: Onboarding,
      props: { lockedRole: 'student' },
    });
  });

  it('an account without a role chooses one', async () => {
    expect(await openAs({})).toMatchObject({ type: Onboarding, props: { lockedRole: undefined } });
  });

  it('an account that asked to teach waits for an admin instead of answering again', async () => {
    expect(await openAs({ onboarding_completed: true })).toMatchObject({ type: OnboardingPending });
  });

  it('nobody signed in is sent to sign-in', async () => {
    actAsAnonymous();
    expect(await open()).toBe('NEXT_REDIRECT /sign-in');
  });
});
