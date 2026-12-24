import { act, fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { inviteShadowUser, sendUserInvite } from '@/app/dashboard/actions';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';

import { UnclaimedStudentsCard } from './TeacherDashboard.Unclaimed';
import type { UnclaimedRow } from './teacher-unclaimed.helpers';

// The invitation itself is the people list's own action; here only: which one, for whom.
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: jest.fn(),
  sendUserInvite: jest.fn(),
}));

const row = (over: Partial<UnclaimedRow> = {}): UnclaimedRow => ({
  studentId: 's1',
  name: 'Ola Nowak',
  inviteAddress: 'ola@example.com',
  isResend: true,
  state: 'expired',
  reason: 'expired',
  ...over,
});

const renderCard = async (rows: UnclaimedRow[]) =>
  renderPolish(await resolveServerTree(<UnclaimedStudentsCard rows={rows} />));
const rows = () => screen.getAllByTestId('unclaimed-row');
const click = (name: string) =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name })));

beforeEach(() => {
  jest.clearAllMocks();
  __setMockLocale('pl');
  jest.mocked(inviteShadowUser).mockResolvedValue({ success: true, delivery: 'invite' });
  jest.mocked(sendUserInvite).mockResolvedValue({ success: true, delivery: 'invite' });
});
afterEach(() => __setMockLocale('en'));

describe('UnclaimedStudentsCard', () => {
  it('is not there when every student has claimed their account', async () => {
    await renderCard([]);
    expect(screen.queryByTestId('unclaimed-students')).not.toBeInTheDocument();
  });

  it('says who has no account yet, why it matters, and opens the student', async () => {
    await renderCard([row()]);
    expect(
      screen.getByRole('region', { name: 'Nie odebrali jeszcze konta · 1' })
    ).toHaveTextContent('Bez konta nie mogą zapisywać ćwiczeń.');
    expect(rows()[0]).toHaveTextContent('Ola Nowak');
    expect(screen.getByRole('link', { name: 'Ola Nowak' })).toHaveAttribute(
      'href',
      '/dashboard/users/s1'
    );
  });

  it.each([
    ['afterFirstLesson', 'Po pierwszej lekcji — zaproś do Strummy'],
    ['expired', 'Zaproszenie wygasło'],
    ['notInvited', 'Bez zaproszenia'],
    ['neverSignedIn', 'Bez pierwszego logowania'],
    ['sent', 'Zaproszenie wysłane'],
    ['noAddress', 'Brak adresu e-mail'],
  ] as const)('explains "%s"', async (reason, text) => {
    await renderCard([row({ reason })]);
    expect(rows()[0]).toHaveTextContent(text);
  });

  it('sends the invitation again to a student invited before', async () => {
    await renderCard([row()]);
    await click('Wyślij ponownie →');
    expect(jest.mocked(sendUserInvite).mock.calls).toEqual([['s1']]);
    expect(inviteShadowUser).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent('Wysłano');
  });

  it('sends the first invitation to the address on the profile', async () => {
    await renderCard([row({ isResend: false, state: 'not_invited', reason: 'afterFirstLesson' })]);
    await click('Zaproś →');
    expect(jest.mocked(inviteShadowUser).mock.calls).toEqual([['s1', 'ola@example.com']]);
    expect(sendUserInvite).not.toHaveBeenCalled();
  });

  it('gives a student without an address the label only, no button', async () => {
    await renderCard([row({ inviteAddress: null, reason: 'noAddress' })]);
    expect(within(rows()[0]).queryByRole('button')).not.toBeInTheDocument();
    expect(rows()[0]).toHaveTextContent('Brak adresu e-mail');
  });

  it('falls back to the address, then to "Uczeń", for a student without a name', async () => {
    await renderCard([
      row({ name: null }),
      row({ studentId: 's2', name: null, inviteAddress: null, reason: 'noAddress' }),
    ]);
    expect(rows().map((r) => within(r).getByRole('link').getAttribute('aria-label'))).toEqual([
      'ola@example.com',
      'Uczeń',
    ]);
  });

  it.each([
    [5, null],
    [6, 'i jeszcze 1 uczeń →'],
    [9, 'i jeszcze 4 uczniów →'],
  ])('stays short with %i students and counts all of them', async (count, more) => {
    await renderCard(
      Array.from({ length: count }, (_, i) => row({ studentId: `s${i}`, name: `Uczeń ${i}` }))
    );
    expect(rows()).toHaveLength(5);
    expect(
      screen.getByRole('heading', { name: `Nie odebrali jeszcze konta · ${count}` })
    ).toBeInTheDocument();
    const rest = screen.queryByRole('link', { name: /^i jeszcze \d/ });
    expect(rest?.textContent ?? null).toBe(more);
    // Not its "Unclaimed" tab: that one leaves out students who were already invited.
    if (rest) expect(rest).toHaveAttribute('href', '/dashboard/users');
  });
});
