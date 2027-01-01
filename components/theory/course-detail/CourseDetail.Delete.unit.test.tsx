import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { CourseDeleteDialog } from './CourseDetail.Delete';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const mockDelete = jest.fn();
jest.mock('@/app/dashboard/theory/actions', () => ({
  deleteTheoryCourse: (...a: unknown[]) => mockDelete(...a),
}));

const onOpenChange = jest.fn();
const setup = () =>
  renderPolish(
    <CourseDeleteDialog
      open
      onOpenChange={onOpenChange}
      courseId="c-1"
      title="Rytm"
      chapterCount={6}
      studentCount={4}
    />
  );

beforeEach(() => jest.clearAllMocks());

describe('CourseDeleteDialog (pl)', () => {
  it('names the chapters and students affected', () => {
    setup();
    expect(screen.getByText(/6 rozdziałów/)).toBeInTheDocument();
    expect(screen.getByText(/4 uczniowie stracą dostęp/)).toBeInTheDocument();
  });

  it('cancel does not delete', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(mockDelete).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('confirm deletes and returns to the list', async () => {
    mockDelete.mockResolvedValue({ success: true });
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Usuń kurs' }));
    expect(mockDelete).toHaveBeenCalledWith('c-1');
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/theory'));
  });

  it('a failure shows a fixed message and stays open', async () => {
    mockDelete.mockResolvedValue({ success: false, error: 'db exploded' });
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Usuń kurs' }));
    expect(
      await screen.findByText('Nie udało się usunąć kursu. Spróbuj ponownie.')
    ).toBeInTheDocument();
    expect(screen.queryByText('db exploded')).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('a lost connection shows the message and the dialog can be closed', async () => {
    mockDelete.mockRejectedValue(new TypeError('Failed to fetch'));
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Usuń kurs' }));
    expect(
      await screen.findByText('Nie udało się usunąć kursu. Spróbuj ponownie.')
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
