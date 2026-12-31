import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { CreateStudentForm } from './CreateStudentForm';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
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
    renderWithIntl(<CreateStudentForm canSetRate />);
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

  it('leaves the rate out for a teacher who does not run billing, and keeps the notes', () => {
    renderWithIntl(<CreateStudentForm canSetRate={false} />);
    const card = screen.getByTestId('student-card-billing');
    expect(within(card).getByText('Notes')).toBeInTheDocument();
    expect(within(card).getByText('0 of 1')).toBeInTheDocument();
    expect(screen.getByText(/Send the invite from the student’s profile/)).toBeInTheDocument();
    expect(screen.queryByText(/first lesson is paid/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('lesson-rate-input')).not.toBeInTheDocument();
    expect(screen.getByTestId('create-student-preview')).not.toHaveTextContent(/rate/i);
  });

  // #3743: every field is reachable by its label (axe: label, select-name).
  it('names every field and groups the multi-button controls', () => {
    renderWithIntl(<CreateStudentForm canSetRate />);
    for (const name of [/^start date/i, /^instrument/i, /^day/i, /^time/i, /^rate/i]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    expect(screen.getByRole('group', { name: /level/i })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: /length|duration/i })).toBeInTheDocument();
  });

  it('folds the guardian fields under a toggle and counts them once opened', () => {
    renderWithIntl(<CreateStudentForm canSetRate />);
    expect(screen.queryByText('Parent / guardian name')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^\+ Guardian \(optional\)/ }));
    const contact = within(screen.getByTestId('student-card-contact'));
    expect(contact.getByText('0 of 4')).toBeInTheDocument();
    expect(contact.getByPlaceholderText('e.g. anna@example.com')).toBeInTheDocument();
  });

  it('blocks submission and highlights the name when it is missing', () => {
    const { container } = renderWithIntl(<CreateStudentForm canSetRate />);
    fireEvent.submit(container.querySelector('form')!);

    expect(screen.getByText('Enter the full name.')).toBeInTheDocument();
    expect(screen.getByText('Fix the highlighted fields.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('submits the student with intake defaults and redirects', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'new-student-id' }) });
    renderWithIntl(<CreateStudentForm canSetRate />);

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
    renderWithIntl(<CreateStudentForm canSetRate />);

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
    renderWithIntl(<CreateStudentForm canSetRate />);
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
    renderWithIntl(<CreateStudentForm canSetRate />);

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
    renderWithIntl(<CreateStudentForm canSetRate />);

    fillName('Emma Johnson');
    fireEvent.click(screen.getByTestId('create-student-submit'));

    expect(await screen.findByText('Could not add the student. Try again.')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('adds a student with an e-mail without inviting them: that comes with the first payment', async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ id: 'saved-id' }) });
    renderWithIntl(<CreateStudentForm canSetRate />);
    expect(
      screen.getByText(/We send the invite once the first lesson is paid/)
    ).toBeInTheDocument();
    fillName('Sam Lee');
    fireEvent.change(screen.getByPlaceholderText('e.g. emilia@example.com'), {
      target: { value: 'sam@example.com' },
    });
    fireEvent.click(screen.getByTestId('create-student-submit'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users/saved-id'));
  });
});
