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
    expect(screen.getByRole('heading', { level: 1, name: 'Add a student' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'Students',
      })
    ).toHaveAttribute('href', '/dashboard/users');
    // The four cards, each with its "N of M" counter.
    const counters = {
      'student-card-identity': '3 of 5',
      'student-card-contact': '0 of 2',
      'student-card-schedule': '2 of 3',
      'student-card-billing': '0 of 2',
    };
    Object.entries(counters).forEach(([id, count]) =>
      expect(within(screen.getByTestId(id)).getByText(count)).toBeInTheDocument()
    );
    expect(screen.getByPlaceholderText('e.g. Emma Johnson')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Beginner' })).toBeInTheDocument();
    expect(screen.getByTestId('create-student-submit')).toBeInTheDocument();
    // Breadcrumb "current" crumb + the preview card placeholder name.
    expect(screen.getAllByText('New student').length).toBeGreaterThanOrEqual(1);
  });

  // #3743: every field is reachable by its label (axe: label, select-name).
  it('names every field and groups the multi-button controls', () => {
    renderWithIntl(<CreateStudentForm />);
    for (const name of [/^start date/i, /^instrument/i, /^day/i, /^time/i, /^rate/i]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    expect(screen.getByRole('group', { name: /level/i })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /length|duration/i })).toBeInTheDocument();
  });

  // POST /api/users invites at once (F02.1/F02.2); the hint used to promise "sent when you're ready".
  it('says under the e-mail field that the invite goes out right away', () => {
    renderWithIntl(<CreateStudentForm />);
    const contact = within(screen.getByTestId('student-card-contact'));
    expect(contact.getByText('We send the invite to this address right away')).toBeInTheDocument();
  });

  it('folds the guardian fields under a toggle and counts them once opened', () => {
    renderWithIntl(<CreateStudentForm />);
    expect(screen.queryByText('Parent / guardian name')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^\+ Guardian \(optional\)/ }));
    const contact = within(screen.getByTestId('student-card-contact'));
    expect(contact.getByText('0 of 4')).toBeInTheDocument();
    expect(contact.getByPlaceholderText('e.g. anna@example.com')).toBeInTheDocument();
  });

  it('blocks submission and highlights the name when it is missing', () => {
    const { container } = renderWithIntl(<CreateStudentForm />);
    fireEvent.submit(container.querySelector('form')!);

    expect(screen.getByText('Enter the full name.')).toBeInTheDocument();
    expect(screen.getByText('Fix the highlighted fields.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits the student with intake defaults and redirects', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'new-student-id' }) });
    renderWithIntl(<CreateStudentForm />);

    fillName('Emma Johnson');
    fireEvent.click(screen.getByTestId('create-student-submit'));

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
    fireEvent.change(screen.getByPlaceholderText('e.g. emilia@example.com'), {
      target: { value: 'sam@example.com' },
    });
    fireEvent.change(screen.getByPlaceholderText('e.g. 120'), { target: { value: '80' } });
    fireEvent.click(screen.getByTestId('create-student-submit'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.inviteEmail).toBe('sam@example.com');
    expect(body.lessonRate).toBe(80);
  });

  it('stops at a rate that is not an amount, then sends one typed with a comma', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'id-4' }) });
    renderWithIntl(<CreateStudentForm />);
    const rate = screen.getByTestId('lesson-rate-input');

    fillName('Sam Lee');
    fireEvent.change(rate, { target: { value: '80 an hour' } });
    fireEvent.click(screen.getByTestId('create-student-submit'));
    expect(screen.getByText('Enter an amount, e.g. 120 or 120.50.')).toBeInTheDocument();
    expect(rate).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(rate, { target: { value: '80,50' } });
    expect(rate).toHaveAttribute('aria-invalid', 'false');
    fireEvent.click(screen.getByTestId('create-student-submit'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string).lessonRate).toBe(80.5);
  });

  it('sends the selected level in the payload', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'id-3' }) });
    renderWithIntl(<CreateStudentForm />);

    fillName('Ada Byron');
    fireEvent.click(screen.getByRole('radio', { name: 'Advanced' }));
    fireEvent.click(screen.getByTestId('create-student-submit'));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.skillLevel).toBe('advanced');
  });

  it('shows the generic message for a server error, without navigating', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'Email already invited.' }),
    });
    renderWithIntl(<CreateStudentForm />);

    fillName('Emma Johnson');
    fireEvent.click(screen.getByTestId('create-student-submit'));

    expect(await screen.findByText('Could not add the student. Try again.')).toBeInTheDocument();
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
      fireEvent.change(screen.getByPlaceholderText('e.g. emilia@example.com'), {
        target: { value: 'sam@example.com' },
      });
      fireEvent.click(screen.getByTestId('create-student-submit'));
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
      expect(await screen.findByText('Still not sent. Try again in a moment.')).toBeInTheDocument();
      // Production replaces a thrown text with an English paragraph for developers.
      expect(screen.queryByText(/smtp down/)).not.toBeInTheDocument();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('does not create the student twice on a second submit', async () => {
      submitWithEmail();
      await screen.findByText('Student saved, but the invitation was not sent.');
      // The panel renders inside the transition; the button reads "Add student" again only once it ends.
      fireEvent.click(await screen.findByTestId('create-student-submit'));
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
