/**
 * Component tests: Settings — the Profile tab of `/dashboard/settings`
 * (profile form + danger zone), plus `SettingsShell`, the Claude Design
 * "Account · Settings" rail that frames every settings tab.
 *
 * The shell owns the page heading and the tab links (Profile, Notifications,
 * and — for teachers/admins — Integrations and API keys); `Settings` itself is
 * just the Profile tab's content.
 *
 * @see components/settings/Settings.tsx
 * @see components/settings/Settings.Shell.tsx
 * @see components/settings/profile/Settings.AvatarUpload.tsx
 */

import React from 'react';
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { renderWithIntl, renderPolish, renderServerTree } from '@/lib/testing/intl-test-utils';
import { Settings } from './Settings';
import type { SettingsRole } from './settings.helpers';
import { SettingsShell } from './Settings.Shell';
import { updateLocaleAction, updateProfileNameAction } from '@/app/actions/profile-settings';
import { requestAccountDeletion, cancelAccountDeletion } from '@/app/actions/account';
import { createClient } from '@/lib/supabase/client';
import { uploadAvatar } from '@/lib/storage/avatar';

jest.mock('@/app/actions/profile-settings', () => ({
  updateProfileNameAction: jest.fn(),
  updateLocaleAction: jest.fn(),
}));

jest.mock('@/app/actions/account', () => ({
  requestAccountDeletion: jest.fn(),
  cancelAccountDeletion: jest.fn(),
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/lib/storage/avatar', () => {
  const actual = jest.requireActual('@/lib/storage/avatar');
  return {
    ...actual,
    uploadAvatar: jest.fn(),
  };
});

const mockUpdateProfileNameAction = updateProfileNameAction as jest.Mock;
const mockRequestAccountDeletion = requestAccountDeletion as jest.Mock;
const mockCancelAccountDeletion = cancelAccountDeletion as jest.Mock;
const mockCreateClient = createClient as jest.Mock;
const mockUploadAvatar = uploadAvatar as jest.Mock;

const baseProps = {
  userId: 'user-42',
  email: 'sarah@strummy.app',
  fullName: 'Sarah Chen',
  phone: '+1 555 123 4567',
  avatarUrl: 'https://cdn.example.com/avatars/sarah.png',
  roles: ['teacher', 'admin'] as SettingsRole[],
  deletionScheduledFor: null,
  exportStudentId: null,
};

// The language field is the shadcn (Radix) Select: open it, then pick the option.
// jsdom has no pointer capture or scrollIntoView, which Radix calls on open.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
});
async function pickLanguage(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('combobox', { name: 'Language' }));
  await user.click(await screen.findByRole('option', { name }));
}

describe('Settings', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockUpdateProfileNameAction.mockResolvedValue({ saved: true });
    mockCreateClient.mockReturnValue({
      storage: {
        from: jest.fn(() => ({
          upload: jest.fn(),
          getPublicUrl: jest.fn(() => ({ data: { publicUrl: '' } })),
        })),
      },
    });
  });

  it('renders the profile fields with fixture data', () => {
    renderWithIntl(<Settings {...baseProps} />);

    // The page heading belongs to SettingsShell, not to the Profile tab.
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue(baseProps.email)).toBeDisabled();
    expect(screen.getByText('Teacher')).toBeInTheDocument();
    expect(screen.getByText('Admin')).toBeInTheDocument();
    expect(screen.getByDisplayValue(baseProps.fullName)).toBeEnabled();
    expect(screen.getByDisplayValue(baseProps.phone)).toBeEnabled();
  });

  it('mounts the avatar upload widget with the initial avatar URL', async () => {
    const { container } = renderWithIntl(<Settings {...baseProps} />);

    // The address sits in the hidden `avatar_url` field the profile form submits;
    // the visible address field opens on "or paste an address".
    expect(container.querySelector('input[name="avatar_url"]')).toHaveValue(baseProps.avatarUrl);
    expect(container.querySelector('input[type="url"]')).not.toBeInTheDocument();
    expect(screen.getByText('Upload image')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'or paste an address' }));
    expect(container.querySelector('input[type="url"]')).toHaveValue(baseProps.avatarUrl);
  });

  it('submits the profile form with edited fields plus the current avatar URL', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Settings {...baseProps} />);

    const nameInput = screen.getByDisplayValue(baseProps.fullName);
    await user.clear(nameInput);
    await user.type(nameInput, 'Sarah Connor');

    const phoneInput = screen.getByDisplayValue(baseProps.phone);
    await user.clear(phoneInput);
    await user.type(phoneInput, '+1 555 999 0000');

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mockUpdateProfileNameAction).toHaveBeenCalledTimes(1));

    const [, formData] = mockUpdateProfileNameAction.mock.calls[0];
    expect(formData.get('full_name')).toBe('Sarah Connor');
    expect(formData.get('phone')).toBe('+1 555 999 0000');
    expect(formData.get('avatar_url')).toBe(baseProps.avatarUrl);
  });

  it('sends an emptied phone and picture address as empty, so they can be removed', async () => {
    const user = userEvent.setup();
    const { container } = renderWithIntl(<Settings {...baseProps} />);

    await user.clear(screen.getByLabelText('Phone'));
    await user.click(screen.getByRole('button', { name: 'or paste an address' }));
    await user.clear(container.querySelector('input[type="url"]') as HTMLInputElement);
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(mockUpdateProfileNameAction).toHaveBeenCalledTimes(1));
    const [, formData] = mockUpdateProfileNameAction.mock.calls[0];
    expect(formData.get('phone')).toBe('');
    expect(formData.get('avatar_url')).toBe('');
  });

  it('shows a saved confirmation after a successful submit', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Settings {...baseProps} />);

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(screen.getByText(/Saved/)).toBeInTheDocument());
  });

  it('surfaces a returned error without showing the saved confirmation', async () => {
    mockUpdateProfileNameAction.mockResolvedValue({ error: 'Could not save. Try again.' });
    const user = userEvent.setup();
    renderWithIntl(<Settings {...baseProps} />);

    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(screen.getByText('Could not save. Try again.')).toBeInTheDocument());
    expect(screen.queryByText(/Saved/)).not.toBeInTheDocument();
  });

  it('uploads a selected image file and reflects the new URL in the avatar field', async () => {
    mockUploadAvatar.mockResolvedValue({ url: 'https://cdn.example.com/avatars/new.png' });
    const { container } = renderWithIntl(<Settings {...baseProps} />);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['fake-bytes'], 'avatar.png', { type: 'image/png' });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(container.querySelector('input[name="avatar_url"]')).toHaveValue(
        'https://cdn.example.com/avatars/new.png'
      )
    );
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();
    expect(mockUploadAvatar).toHaveBeenCalledWith(expect.anything(), baseProps.userId, file);
  });

  it('shows a validation error for an unsupported file type without calling uploadAvatar', async () => {
    const { container } = renderWithIntl(<Settings {...baseProps} />);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['not-an-image'], 'notes.txt', { type: 'text/plain' });

    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() =>
      expect(screen.getByTestId('avatar-upload-error')).toHaveTextContent(
        'Please choose a PNG, JPEG, WebP, or GIF image.'
      )
    );
    expect(mockUploadAvatar).not.toHaveBeenCalled();
  });

  // The only language switch used to live in the sidebar's account menu, where
  // an invited student who landed in English had no reason to look (#1176).
  it('lets the user pick the language on the profile card and saves it at once', async () => {
    jest.mocked(updateLocaleAction).mockResolvedValue({});
    const user = userEvent.setup();
    renderWithIntl(<Settings {...baseProps} />);

    const language = screen.getByRole('combobox', { name: 'Language' });
    expect(language).toHaveTextContent('English');

    await pickLanguage(user, 'Polski');

    await waitFor(() => expect(updateLocaleAction).toHaveBeenCalledWith('pl'));
    // It confirms itself beside the field and is not an unsaved edit of the form.
    expect(await screen.findByText(/Saved/)).toBeInTheDocument();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('says so when the language could not be saved', async () => {
    jest.mocked(updateLocaleAction).mockResolvedValue({ error: 'Could not save. Try again.' });
    renderWithIntl(<Settings {...baseProps} />);

    await pickLanguage(userEvent.setup(), 'Polski');

    expect(
      await screen.findByText('Could not change the language. Try again.')
    ).toBeInTheDocument();
  });

  it('shows "Unsaved changes" after an edit and "Saved" once the save went through', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Settings {...baseProps} />);
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();

    await user.type(screen.getByDisplayValue(baseProps.fullName), '!');
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByText(/✓ Saved/)).toBeInTheDocument();
    expect(screen.queryByText('Unsaved changes')).not.toBeInTheDocument();
  });

  it('marks the field the server refused and keeps the edits', async () => {
    mockUpdateProfileNameAction.mockResolvedValue({
      error: 'Valid phone number required',
      fieldErrors: { phone: 'Valid phone number required' },
    });
    const user = userEvent.setup();
    renderWithIntl(<Settings {...baseProps} />);

    const phone = screen.getByLabelText('Phone');
    await user.clear(phone);
    await user.type(phone, 'abc');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(phone).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByText('Valid phone number required')).toBeInTheDocument();
    expect(phone).toHaveValue('abc');
    // Typing again takes the stale message away.
    await user.type(phone, 'd');
    expect(phone).toHaveAttribute('aria-invalid', 'false');
  });

  it('shows "No role" for a profile without a role', () => {
    renderWithIntl(<Settings {...baseProps} roles={[]} />);
    expect(screen.getByText('No role')).toBeInTheDocument();
  });

  it('gives a student their own data as a PDF and as an Excel file', () => {
    renderWithIntl(<Settings {...baseProps} roles={['student']} exportStudentId="profile-7" />);
    const href = '/api/exports/student/profile-7?format=';
    expect(screen.getByRole('link', { name: 'Download PDF' })).toHaveAttribute(
      'href',
      `${href}pdf`
    );
    expect(screen.getByRole('link', { name: 'Download Excel' })).toHaveAttribute(
      'href',
      `${href}xlsx`
    );
  });

  it('shows no data export to an account that is not a student', () => {
    renderWithIntl(<Settings {...baseProps} />);
    expect(screen.queryByText('Download your data')).not.toBeInTheDocument();
  });

  describe('Danger zone', () => {
    const openDialog = async () => {
      const user = userEvent.setup();
      await user.click(screen.getByRole('button', { name: /delete account/i }));
      return { user, dialog: await screen.findByRole('alertdialog') };
    };

    it('renders a delete account button when no deletion is scheduled', () => {
      renderWithIntl(<Settings {...baseProps} />);

      expect(screen.getByText('Danger zone')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /delete account/i })).toBeInTheDocument();
    });

    it('asks in a dialog and does nothing until the user confirms', async () => {
      renderWithIntl(<Settings {...baseProps} />);
      const { dialog } = await openDialog();

      expect(within(dialog).getByText('Delete account?')).toBeInTheDocument();
      expect(mockRequestAccountDeletion).not.toHaveBeenCalled();
    });

    it('does not request deletion when the user cancels the dialog', async () => {
      renderWithIntl(<Settings {...baseProps} />);
      const { user, dialog } = await openDialog();

      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
      expect(mockRequestAccountDeletion).not.toHaveBeenCalled();
    });

    it('requests account deletion after the user confirms in the dialog', async () => {
      mockRequestAccountDeletion.mockResolvedValue({
        success: true,
        scheduledFor: '2026-09-01T00:00:00.000Z',
        message: 'Scheduled',
      });
      renderWithIntl(<Settings {...baseProps} />);
      const { user, dialog } = await openDialog();

      await user.click(within(dialog).getByRole('button', { name: /delete account/i }));

      await waitFor(() => expect(mockRequestAccountDeletion).toHaveBeenCalledTimes(1));
      expect(await screen.findByRole('button', { name: /cancel deletion/i })).toBeInTheDocument();
    });

    it('renders the scheduled deletion date in the user locale and lets the user cancel it', async () => {
      mockCancelAccountDeletion.mockResolvedValue({ success: true });
      const user = userEvent.setup();
      renderPolish(<Settings {...baseProps} deletionScheduledFor="2027-01-05T10:00:00.000Z" />);

      expect(screen.getByText(/5 stycznia 2027/)).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Anuluj usunięcie' }));

      await waitFor(() => expect(mockCancelAccountDeletion).toHaveBeenCalledTimes(1));
      expect(screen.getByRole('button', { name: 'Usuń konto' })).toBeInTheDocument();
    });

    it('surfaces an error returned by the deletion request', async () => {
      mockRequestAccountDeletion.mockResolvedValue({
        error: 'Failed to schedule account deletion.',
      });
      renderWithIntl(<Settings {...baseProps} />);
      const { user, dialog } = await openDialog();

      await user.click(within(dialog).getByRole('button', { name: /delete account/i }));

      await waitFor(() =>
        expect(screen.getByText('Failed to schedule account deletion.')).toBeInTheDocument()
      );
    });
  });
});

describe('SettingsShell', () => {
  it('renders the Account · Settings rail and the active tab as the page heading', async () => {
    await renderServerTree(
      <SettingsShell
        active="profile"
        showOperatorTabs={false}
        showBillingTab={false}
        sub="Your profile."
      >
        <div data-testid="tab-body" />
      </SettingsShell>
    );

    const rail = screen.getByRole('navigation', { name: 'Settings' });
    expect(rail).toHaveTextContent('Account');
    expect(screen.getByRole('heading', { name: 'Profile', level: 1 })).toBeInTheDocument();
    expect(screen.getByText('Settings · Profile')).toBeInTheDocument();
    expect(screen.getByText('Your profile.')).toBeInTheDocument();
    expect(screen.getByTestId('tab-body')).toBeInTheDocument();
  });

  it('links each tab to its route and marks the active one', async () => {
    await renderServerTree(
      <SettingsShell active="notifications" showOperatorTabs={false} showBillingTab={false}>
        <div />
      </SettingsShell>
    );

    const notifications = screen.getByRole('link', { name: /^Notifications/ });
    expect(notifications).toHaveAttribute('href', '/dashboard/settings/notifications');
    expect(notifications).toHaveAttribute('aria-current', 'page');
    const profile = screen.getByRole('link', { name: /^Profile/ });
    expect(profile).toHaveAttribute('href', '/dashboard/settings');
    expect(profile).not.toHaveAttribute('aria-current');
  });

  it('hides the operator tabs (Integrations, API keys) from students', async () => {
    await renderServerTree(
      <SettingsShell active="profile" showOperatorTabs={false} showBillingTab={false}>
        <div />
      </SettingsShell>
    );
    expect(screen.queryByRole('link', { name: /^Integrations/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^API keys/ })).not.toBeInTheDocument();
  });

  it('shows the operator tabs to teachers/admins', async () => {
    await renderServerTree(
      <SettingsShell active="integrations" showOperatorTabs showBillingTab={false}>
        <div />
      </SettingsShell>
    );
    expect(screen.getByRole('link', { name: /^Integrations/ })).toHaveAttribute(
      'href',
      '/dashboard/settings?tab=integrations'
    );
    expect(screen.getByRole('link', { name: /^API keys/ })).toHaveAttribute(
      'href',
      '/dashboard/settings?tab=apiKeys'
    );
    expect(screen.getByRole('heading', { name: 'Integrations', level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Payments/ })).not.toBeInTheDocument();
  });

  it('shows the payments tab to who runs billing', async () => {
    await renderServerTree(
      <SettingsShell active="billing" showOperatorTabs showBillingTab>
        <div />
      </SettingsShell>
    );
    expect(screen.getByRole('link', { name: /^Payments/ })).toHaveAttribute('aria-current', 'page');
  });
});
