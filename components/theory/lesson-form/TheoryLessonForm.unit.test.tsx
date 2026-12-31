import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { TheoryLessonForm } from './TheoryLessonForm';
import { TheoryLessonDeleteDialog } from './TheoryLessonForm.Delete';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
const mockDelete = jest.fn();
jest.mock('@/app/dashboard/theory/actions', () => ({
  createTheoryLesson: (...a: unknown[]) => mockCreate(...a),
  updateTheoryLesson: (...a: unknown[]) => mockUpdate(...a),
  deleteTheoryLesson: (...a: unknown[]) => mockDelete(...a),
}));
jest.mock('../reader/ChapterContent', () => ({
  ChapterContent: ({ content }: { content: string }) => <div data-testid="preview">{content}</div>,
}));

beforeEach(() => jest.clearAllMocks());

const editProps = {
  courseId: 'c-1',
  courseTitle: 'Podstawy',
  mode: 'edit' as const,
  lessonId: 'l-1',
  defaultValues: { title: 'Interwały', content: '## Hej', excerpt: '', is_published: true },
};

describe('TheoryLessonForm (pl)', () => {
  it('shows the course link, counters and requires a title', async () => {
    renderPolish(<TheoryLessonForm courseId="c-1" courseTitle="Podstawy" mode="create" />);
    expect(screen.getByRole('link', { name: 'Podstawy' })).toHaveAttribute(
      'href',
      '/dashboard/theory/c-1'
    );
    expect(screen.getByText('0/255')).toBeInTheDocument();
    expect(screen.getByText('0/500')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Tytuł rozdziału'), 'Ab');
    expect(screen.getByText('2/255')).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Tytuł rozdziału'));
    await userEvent.click(screen.getByRole('button', { name: 'Utwórz rozdział' }));
    expect(await screen.findByText('Tytuł jest wymagany')).toBeInTheDocument();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('rejects an excerpt over 500 characters', async () => {
    renderPolish(<TheoryLessonForm courseId="c-1" courseTitle="Podstawy" mode="create" />);
    await userEvent.type(screen.getByLabelText('Tytuł rozdziału'), 'A');
    await userEvent.click(screen.getByLabelText('Zajawka (opcjonalnie)'));
    await userEvent.paste('x'.repeat(501));
    await userEvent.click(screen.getByRole('button', { name: 'Utwórz rozdział' }));
    expect(await screen.findByText('Zajawka może mieć najwyżej 500 znaków')).toBeInTheDocument();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('switches between Edit and Preview', async () => {
    renderPolish(<TheoryLessonForm {...editProps} />);
    expect(screen.getByLabelText('Treść (Markdown)')).toHaveValue('## Hej');
    await userEvent.click(screen.getByRole('tab', { name: 'Podgląd' }));
    expect(screen.getByTestId('preview')).toHaveTextContent('## Hej');
    await userEvent.click(screen.getByRole('tab', { name: 'Edycja' }));
    expect(screen.getByLabelText('Treść (Markdown)')).toBeInTheDocument();
  });

  it('creates a chapter and opens it', async () => {
    mockCreate.mockResolvedValue({ success: true, lessonId: 'l-9' });
    renderPolish(<TheoryLessonForm courseId="c-1" courseTitle="Podstawy" mode="create" />);
    await userEvent.type(screen.getByLabelText('Tytuł rozdziału'), 'Rytm');
    await userEvent.click(screen.getByRole('button', { name: 'Utwórz rozdział' }));
    expect(mockCreate).toHaveBeenCalledWith(
      'c-1',
      expect.objectContaining({ title: 'Rytm', is_published: false })
    );
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/theory/c-1/l-9'));
  });

  it('shows a generic server error without the raw message', async () => {
    mockUpdate.mockResolvedValue({ success: false, error: 'raw db message' });
    renderPolish(<TheoryLessonForm {...editProps} />);
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(
      await screen.findByText('Nie udało się zapisać rozdziału. Spróbuj ponownie.')
    ).toBeInTheDocument();
    expect(screen.queryByText('raw db message')).not.toBeInTheDocument();
  });

  it.each([
    ['create' as const, mockCreate, 'Utwórz rozdział'],
    ['edit' as const, mockUpdate, 'Zapisz zmiany'],
  ])('%s: a lost connection unlocks the form and keeps the text', async (mode, action, button) => {
    action.mockRejectedValue(new TypeError('Failed to fetch'));
    renderPolish(<TheoryLessonForm {...editProps} mode={mode} />);
    await userEvent.type(screen.getByLabelText('Tytuł rozdziału'), ' x');
    await userEvent.click(screen.getByRole('button', { name: button }));
    expect(
      await screen.findByText('Nie udało się zapisać rozdziału. Spróbuj ponownie.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: button })).toBeEnabled();
    expect(screen.getByLabelText('Tytuł rozdziału')).toHaveValue('Interwały x');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('asks before leaving an edited form', async () => {
    renderPolish(<TheoryLessonForm {...editProps} />);
    await userEvent.type(screen.getByLabelText('Tytuł rozdziału'), ' x');
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(await screen.findByText('Wyjść bez zapisu?')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('offers "Delete chapter…" for a saved chapter only', async () => {
    const { unmount } = renderPolish(<TheoryLessonForm {...editProps} mode="create" />);
    expect(screen.queryByRole('button', { name: 'Usuń rozdział…' })).not.toBeInTheDocument();
    unmount();

    renderPolish(<TheoryLessonForm {...editProps} />);
    // One button for phones and one for desktops; CSS shows one of them.
    await userEvent.click(screen.getAllByRole('button', { name: 'Usuń rozdział…' })[0]);
    expect(await screen.findByText('Usunąć rozdział?')).toBeInTheDocument();
  });
});

describe('TheoryLessonDeleteDialog (pl)', () => {
  const dialogProps = {
    open: true,
    onOpenChange: jest.fn(),
    courseId: 'c-1',
    lessonId: 'l-1',
    title: 'Interwały',
  };

  it('deletes on confirmation and returns to the course', async () => {
    mockDelete.mockResolvedValue({ success: true });
    renderPolish(<TheoryLessonDeleteDialog {...dialogProps} />);
    expect(mockDelete).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole('button', { name: 'Usuń rozdział' }));
    expect(mockDelete).toHaveBeenCalledWith('l-1', 'c-1');
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/theory/c-1'));
  });

  it('keeps the dialog open with an alert when deleting fails', async () => {
    mockDelete.mockResolvedValue({ success: false, error: 'rls' });
    renderPolish(<TheoryLessonDeleteDialog {...dialogProps} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Usuń rozdział' }));
    expect(
      await screen.findByText('Nie udało się usunąć rozdziału. Spróbuj ponownie.')
    ).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('a lost connection shows the alert and the dialog can be closed', async () => {
    mockDelete.mockRejectedValue(new TypeError('Failed to fetch'));
    renderPolish(<TheoryLessonDeleteDialog {...dialogProps} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Usuń rozdział' }));
    expect(
      await screen.findByText('Nie udało się usunąć rozdziału. Spróbuj ponownie.')
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(dialogProps.onOpenChange).toHaveBeenCalledWith(false);
  });
});
