import '@testing-library/jest-dom';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@supabase/supabase-js';

import { renderServerTree as render } from '@/lib/testing/intl-test-utils';
import { AccountHeader, AuthAccount } from './index';

const NOW = new Date('2026-12-22T12:00:00Z');
const ACCOUNT: User = {
  id: 'auth-1',
  aud: 'authenticated',
  email: 'jamie@example.com',
  created_at: '2026-07-19T20:00:00Z',
  email_confirmed_at: '2026-07-19T20:00:00Z',
  last_sign_in_at: '2026-12-22T10:00:00Z',
  app_metadata: { provider: 'email' },
  user_metadata: { full_name: 'Jamie Fret' },
  identities: [
    {
      id: 'auth-1',
      user_id: 'auth-1',
      identity_id: 'method-1',
      provider: 'email',
      identity_data: { email: 'jamie@example.com' },
    },
  ],
};
const PROFILE = {
  id: 'profile-1',
  fullName: 'Jamie Fret',
  email: 'jamie@example.com',
  inviteEmail: null,
  roles: ['student' as const],
};

describe('AuthAccount', () => {
  it('answers the main questions and shows every id', async () => {
    await render(<AuthAccount account={ACCOUNT} profileId="profile-1" json="{}" now={NOW} />);
    expect(screen.getByText('2 hours ago')).toBeInTheDocument();
    expect(screen.getByText('confirmed')).toBeInTheDocument();
    for (const id of ['auth-1', 'profile-1', 'method-1']) {
      expect(screen.getByText(id)).toBeInTheDocument();
    }
    expect(screen.getByText('user_metadata.full_name')).toBeInTheDocument();
    expect(screen.getByText(/^Has not happened: .*invitation/)).toBeInTheDocument();
  });

  it('survives an account with no method and no sign-in', async () => {
    const bare = { ...ACCOUNT, identities: undefined, last_sign_in_at: undefined };
    await render(<AuthAccount account={bare} profileId="profile-1" json="{}" now={NOW} />);
    expect(screen.getByText('never')).toBeInTheDocument();
    expect(screen.getByText('This account has no sign-in method.')).toBeInTheDocument();
  });
});

describe('AccountHeader', () => {
  it('shows the state, the role and a way back to the person', async () => {
    await render(<AccountHeader profile={PROFILE} state="banned" json="{}" />);
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText('jamie@example.com · Student')).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation')).getByRole('link', { name: 'Jamie Fret' })
    ).toHaveAttribute('href', '/dashboard/users/profile-1');
  });

  it('copies the server answer, and says so when the browser refuses', async () => {
    const user = userEvent.setup();
    const write = jest.spyOn(navigator.clipboard, 'writeText').mockResolvedValueOnce();
    await render(<AccountHeader profile={PROFILE} state="active" json='{"id":"auth-1"}' />);
    await user.click(screen.getByRole('button', { name: 'Copy JSON' }));
    expect(write).toHaveBeenCalledWith('{"id":"auth-1"}');
    write.mockRejectedValueOnce(new Error('denied'));
    await user.click(await screen.findByRole('button', { name: 'Copied' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Could not copy' })).toBeInTheDocument()
    );
  });

  it('has nothing to copy when there is no account', async () => {
    await render(<AccountHeader profile={PROFILE} state="no-account" />);
    expect(screen.getByText('No account')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
