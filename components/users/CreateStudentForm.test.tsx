import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { CreateStudentForm } from './CreateStudentForm';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockSendUserInvite = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  sendUserInvite: (...args: unknown[]) => mockSendUserInvite(...args),
}));

const fetchMock = jest.fn();
global.fetch = fetchMock as unknown as typeof fetch;

const fillName = (value: string) =>
  fireEvent.change(screen.getByPlaceholderText('e.g. Emma Johnson'), { target: { value } });

beforeEach(() => {
  jest.clearAllMocks();
});

describe('CreateStudentForm', () => {
  it('renders the four intake sections and preview', () => {
    renderWithIntl(<CreateStudentForm />);
    // FormPageHeader: "Add a *student*." under a Students › New student breadcrumb.
    expect(screen.getByRole('heading', { name: /^Add a\s+student\s*\.$/ })).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'Students',
      })
    ).toHaveAttribute('href', '/dashboard/users');
    expect(screen.getByText('I · IDENTITY')).toBeInTheDocument();
    expect(screen.getByText('II · CONTACT')).toBeInTheDocument();
    expect(screen.getByText('III · SCHEDULE')).toBeInTheDocument();
    expect(screen.getByText('IV · BILLING')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('e.g. Emma Johnson')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^beginner$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add student' })).toBeInTheDocument();
    // Breadcrumb "current" crumb + the preview card placeholder name.
    expect(screen.getAllByText('New student').length).toBeGreaterThanOrEqual(1);
  });

  it('blocks submission and highlights the name when it is missing', () => {
    const { container } = renderWithIntl(<CreateStudentForm />);
    // Full name is HTML-required, so a real click is blocked by native
    // validation; dispatch submit directly to exercise the guard.
    fireEvent.submit(container.querySelector('form')!);

    expect(screen.getByText('Full name is required.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits the student with intake defaults and redirects', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'new-student-id' }) });
    renderWithIntl(<CreateStudentForm />);

    fillName('Emma Johnson');
    fireEvent.click(screen.getByRole('button', { name: 'Add student' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [, requestInit] = fetchMock.mock.calls[0];
    const body = JSON.parse(requestInit.body as string);
    expect(body).toMatchObject({
      full_name: 'Emma Johnson',
      isStudent: true,
      isShadow: true,
      skillLevel: 'beginner',
      instrument: 'Guitar',
      lessonDayOfWeek: 4,
      lessonDurationMinutes: 45,
      billingCycle: 'monthly',
    });
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users/new-student-id'));
  });

  it('maps student email to inviteEmail and parses the rate to a number', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'id-2' }) });
    renderWithIntl(<CreateStudentForm />);

    fillName('Sam Lee');
    fireEvent.change(screen.getByPlaceholderText('student@email.com'), {
      target: { value: 'sam@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('120'), { target: { value: '80' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add student' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.inviteEmail).toBe('sam@example.com');
    expect(body.lessonRate).toBe(80);
  });

  it('sends the selected level in the payload', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'id-3' }) });
    renderWithIntl(<CreateStudentForm />);

    fillName('Ada Byron');
    fireEvent.click(screen.getByRole('button', { name: /^advanced$/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Add student' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.skillLevel).toBe('advanced');
  });

  it('surfaces a server error without navigating', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Email already invited.' }),
    });
    renderWithIntl(<CreateStudentForm />);

    fillName('Emma Johnson');
    fireEvent.click(screen.getByRole('button', { name: 'Add student' }));

    expect(await screen.findByText('Email already invited.')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  // 1493: POST /api/users answers 201 with `inviteSent: false` when the mail fails.
  describe('when the student is saved but the invite is not sent', () => {
    const submitWithEmail = () => {
      fetchMock.mockResolvedValue({
        ok: true,
        json: async () => ({ id: 'saved-id', inviteSent: false }),
      });
      renderWithIntl(<CreateStudentForm />);
      fillName('Sam Lee');
      fireEvent.change(screen.getByPlaceholderText('student@email.com'), {
        target: { value: 'sam@example.com' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Add student' }));
    };

    it('says so, stays on the form and links to the saved profile', async () => {
      submitWithEmail();
      expect(
        await screen.findByText('Student saved, but the invitation was not sent.')
      ).toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalled();
      expect(screen.getByRole('link', { name: 'Open student profile' })).toHaveAttribute(
        'href',
        '/dashboard/users/saved-id'
      );
    });

    it('retries the invite and continues to the profile once it is sent', async () => {
      mockSendUserInvite.mockResolvedValueOnce({ success: true, delivery: 'invite' });
      submitWithEmail();
      fireEvent.click(await screen.findByRole('button', { name: 'Retry invitation' }));
      await waitFor(() => expect(mockSendUserInvite).toHaveBeenCalledWith('saved-id'));
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users/saved-id'));
    });

    it('keeps the failure visible when the retry fails too', async () => {
      mockSendUserInvite.mockRejectedValueOnce(new Error('Failed to send invite: smtp down'));
      submitWithEmail();
      fireEvent.click(await screen.findByRole('button', { name: 'Retry invitation' }));
      expect(
        await screen.findByText('Still not sent: Failed to send invite: smtp down')
      ).toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('does not create the student twice on a second submit', async () => {
      submitWithEmail();
      await screen.findByText('Student saved, but the invitation was not sent.');
      // The panel renders inside the transition; the button reads "Add student" again only once it ends.
      fireEvent.click(await screen.findByRole('button', { name: 'Add student' }));
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
