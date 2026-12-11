import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { CourseAccessManager } from './CourseAccessManager';

const mockGrant = jest.fn();
const mockRevoke = jest.fn();
jest.mock('@/app/dashboard/theory/actions', () => ({
  grantCourseAccess: (...a: unknown[]) => mockGrant(...a),
  revokeCourseAccess: (...a: unknown[]) => mockRevoke(...a),
}));

const accessList = [
  {
    id: 'a-1',
    profile_id: 'p-1',
    granted_at: '2026-12-01',
    user: { id: 'p-1', full_name: 'Anna Kowalska', email: 'anna@example.com' },
  },
];
const students = [
  { id: 'p-1', full_name: 'Anna Kowalska', email: 'anna@example.com' },
  { id: 'p-2', full_name: 'Ola Zielińska', email: 'ola@example.com' },
];

const setup = () =>
  renderPolish(<CourseAccessManager courseId="c-1" accessList={accessList} students={students} />);

beforeEach(() => jest.clearAllMocks());

// Radix Select needs these DOM APIs, which jsdom lacks.
beforeAll(() => {
  Element.prototype.hasPointerCapture ??= () => false;
  Element.prototype.releasePointerCapture ??= () => undefined;
  Element.prototype.scrollIntoView ??= () => undefined;
});

const chooseStudent = async (name: string) => {
  await userEvent.click(screen.getByLabelText('Nadaj dostęp'));
  await userEvent.click(await screen.findByRole('option', { name }));
};

describe('CourseAccessManager (pl)', () => {
  it('grants access to the chosen student and says so', async () => {
    mockGrant.mockResolvedValue({ success: true });
    setup();
    await chooseStudent('Ola Zielińska');
    await userEvent.click(screen.getByRole('button', { name: 'Nadaj' }));
    expect(mockGrant).toHaveBeenCalledWith('c-1', ['p-2']);
    expect(await screen.findByText('Nadano dostęp: Ola Zielińska.')).toBeInTheDocument();
  });

  it('offers only students without access and keeps "Nadaj" disabled until one is chosen', async () => {
    setup();
    expect(screen.getByRole('button', { name: 'Nadaj' })).toBeDisabled();
    await userEvent.click(screen.getByLabelText('Nadaj dostęp'));
    expect(await screen.findByRole('option', { name: 'Ola Zielińska' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Anna Kowalska' })).not.toBeInTheDocument();
  });

  it('asks in the row before revoking, and can be cancelled', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Odbierz dostęp: Anna Kowalska' }));
    expect(screen.getByText('Odebrać?')).toBeInTheDocument();
    expect(mockRevoke).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(screen.queryByText('Odebrać?')).not.toBeInTheDocument();
    expect(mockRevoke).not.toHaveBeenCalled();
  });

  it('revokes after confirmation and says so', async () => {
    mockRevoke.mockResolvedValue({ success: true });
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Odbierz dostęp: Anna Kowalska' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tak' }));
    expect(mockRevoke).toHaveBeenCalledWith('c-1', 'p-1');
    expect(await screen.findByText('Odebrano dostęp: Anna Kowalska.')).toBeInTheDocument();
  });

  it('shows a fixed error message when the action fails or throws', async () => {
    mockGrant.mockResolvedValue({ success: false, error: 'db exploded' });
    setup();
    await chooseStudent('Ola Zielińska');
    await userEvent.click(screen.getByRole('button', { name: 'Nadaj' }));
    expect(await screen.findByText('Nie udało się zmienić dostępu.')).toBeInTheDocument();
    expect(screen.queryByText('db exploded')).not.toBeInTheDocument();

    mockRevoke.mockRejectedValue(new Error('network'));
    await userEvent.click(screen.getByRole('button', { name: 'Odbierz dostęp: Anna Kowalska' }));
    await userEvent.click(screen.getByRole('button', { name: 'Tak' }));
    await waitFor(() => expect(mockRevoke).toHaveBeenCalled());
    expect(await screen.findByText('Nie udało się zmienić dostępu.')).toBeInTheDocument();
  });
});
