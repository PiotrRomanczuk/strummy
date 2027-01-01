/** End of a chapter for a student, in Polish: finishing, going on, undo and the error line. */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { ChapterReaderFinish } from './ChapterReader.Finish';

const mockComplete = jest.fn();
const mockUncomplete = jest.fn();
const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('@/app/dashboard/theory/progress-actions', () => ({
  completeTheoryChapter: (...a: unknown[]) => mockComplete(...a),
  uncompleteTheoryChapter: (...a: unknown[]) => mockUncomplete(...a),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

const next = { id: 'l-3', title: 'Akordy durowe i molowe' };
const setup = (props: Partial<Parameters<typeof ChapterReaderFinish>[0]> = {}) =>
  renderPolish(
    <ChapterReaderFinish
      courseId="c-1"
      lessonId="l-2"
      isDone={false}
      next={next}
      isNextOpen={false}
      {...props}
    />
  );

beforeEach(() => jest.clearAllMocks());

describe('ChapterReaderFinish (pl)', () => {
  it('finishes the chapter and goes to the next one', async () => {
    mockComplete.mockResolvedValue({ nextLessonId: 'l-3' });
    setup();
    expect(screen.getByText('Następny: Akordy durowe i molowe')).toBeInTheDocument();
    expect(
      screen.getByText('Następny rozdział otworzy się, gdy ukończysz ten.')
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ukończ i przejdź dalej' }));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/theory/c-1/l-3'));
    expect(mockComplete).toHaveBeenCalledWith('c-1', 'l-2');
  });

  it('finishes the last chapter in place', async () => {
    mockComplete.mockResolvedValue({ nextLessonId: null });
    setup({ next: null });
    await userEvent.click(screen.getByRole('button', { name: 'Oznacz jako ukończony' }));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows a finished chapter with the way on and an undo', async () => {
    mockUncomplete.mockResolvedValue({ isUndone: true });
    setup({ isDone: true, isNextOpen: true });
    expect(screen.getByText('Ukończony')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Przejdź dalej/ })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1/l-3'
    );
    expect(screen.queryByRole('button', { name: 'Ukończ i przejdź dalej' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Cofnij ukończenie' }));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    expect(mockUncomplete).toHaveBeenCalledWith('c-1', 'l-2');
  });

  it('says so when saving fails and stays on the chapter', async () => {
    mockComplete.mockResolvedValue({ error: 'Not allowed' });
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Ukończ i przejdź dalej' }));
    expect(await screen.findByText('Nie udało się zapisać. Spróbuj ponownie.')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });
});
