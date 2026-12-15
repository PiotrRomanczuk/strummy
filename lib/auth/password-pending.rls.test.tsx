/**
 * #3732 under real sessions on the dev stack: an invitee who has not chosen a
 * password (`password_pending`) is sent from the dashboard and onboarding to
 * /accept-invitation, which shows them the password form instead of the
 * "someone is signed in" gate. Another signed-in account still gets the gate.
 * Only Next's navigation is faked.
 */
import '@/tests/helpers/no-log-persist';

import AcceptInvitationPage from '@/app/(auth)/accept-invitation/page';
import DashboardLayout from '@/app/dashboard/layout';
import OnboardingPage from '@/app/onboarding/page';
import AcceptInvitationForm from '@/components/auth/accept-invitation/AcceptInvitationForm';
import { AcceptInvitationSessionGate } from '@/components/auth/accept-invitation/AcceptInvitationSessionGate';
import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  rlsRunId,
  rlsUserMetadata,
  RLS_TEST_PASSWORD,
} from '@/lib/testing/rls';

jest.mock('@/app/design-tokens.css', () => ({}), { virtual: true });
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (path: string) => {
    throw new Error(`NEXT_REDIRECT ${path}`);
  },
}));

type Account = { userId: string; email: string; password: string };

describeIfRls('password_pending invitee (#3732)', () => {
  let service: ReturnType<typeof createServiceClient>;
  let pending: Account;
  let settled: Account;

  beforeAll(async () => {
    service = createServiceClient();
    const seed = async (tag: string, isPending: boolean): Promise<Account> => {
      const user = await createRlsUser(service, 'student', `${tag}-${rlsRunId()}`);
      if (isPending) {
        const { error } = await service.auth.admin.updateUserById(user.userId, {
          user_metadata: { ...rlsUserMetadata(), password_pending: true },
        });
        if (error) throw new Error(`flag failed: ${error.message}`);
      }
      return { userId: user.userId, email: user.email, password: RLS_TEST_PASSWORD };
    };
    pending = await seed('pwpending', true);
    settled = await seed('pwset', false);
  }, 60_000);

  afterAll(async () => {
    for (const account of [pending, settled]) {
      if (account) await service.auth.admin.deleteUser(account.userId);
    }
  });

  it('sends the invitee from the dashboard and onboarding to set a password', async () => {
    await actAs(pending);
    await expect(DashboardLayout({ children: null })).rejects.toThrow(
      'NEXT_REDIRECT /accept-invitation'
    );
    await expect(OnboardingPage()).rejects.toThrow('NEXT_REDIRECT /accept-invitation');
  });

  it('shows the invitee the password form, and anyone else the session gate', async () => {
    await actAs(pending);
    const forInvitee = await AcceptInvitationPage();
    expect(forInvitee.props.children.type).toBe(AcceptInvitationForm);

    await actAs(settled);
    const forOther = await AcceptInvitationPage();
    expect(forOther.props.children.type).toBe(AcceptInvitationSessionGate);
  });
});
