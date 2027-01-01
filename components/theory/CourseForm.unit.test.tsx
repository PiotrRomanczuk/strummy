import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { CourseForm } from './CourseForm';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, back: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('sonner', () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const mockCreate = jest.fn();
const mockUpdate = jest.fn();
jest.mock('@/app/dashboard/theory/actions', () => ({
  createTheoryCourse: (...a: unknown[]) => mockCreate(...a),
  updateTheoryCourse: (...a: unknown[]) => mockUpdate(...a),
}));

beforeEach(() => jest.clearAllMocks());

describe('CourseForm (pl)', () => {
  it('shows one page with Polish labels and no wizard', () => {
    renderPolish(<CourseForm mode="create" />);
    expect(screen.getByLabelText('Tytuł kursu')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Początkujący' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Utwórz kurs' })).toBeInTheDocument();
    expect(screen.queryByText(/Step|Next|Previous/)).not.toBeInTheDocument();
  });

  it('requires a title and does not call the action', async () => {
    renderPolish(<CourseForm mode="create" />);
    await userEvent.click(screen.getByRole('button', { name: 'Utwórz kurs' }));
    expect(await screen.findByText('Tytuł jest wymagany')).toBeInTheDocument();
    expect(mockCreate).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Tytuł kursu'), 'R');
    expect(screen.queryByText('Tytuł jest wymagany')).not.toBeInTheDocument();
  });

  it('creates a course and opens it', async () => {
    mockCreate.mockResolvedValue({ success: true, courseId: 'c-9' });
    renderPolish(<CourseForm mode="create" />);
    await userEvent.type(screen.getByLabelText('Tytuł kursu'), 'Rytm');
    await userEvent.click(screen.getByRole('radio', { name: 'Zaawansowany' }));
    await userEvent.click(screen.getByRole('button', { name: 'Utwórz kurs' }));
    expect(mockCreate).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Rytm', level: 'advanced', is_published: false })
    );
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/theory/c-9'));
  });

  it('edit mode keeps the stored cover and shows a generic server error', async () => {
    mockUpdate.mockResolvedValue({ success: false, error: 'raw db message' });
    renderPolish(
      <CourseForm
        mode="edit"
        courseId="c-1"
        coverImageUrl="https://example.com/a.png"
        defaultValues={{ title: 'Stary', description: '', level: 'beginner', is_published: true }}
      />
    );
    await userEvent.click(screen.getByRole('button', { name: 'Zapisz zmiany' }));
    expect(mockUpdate).toHaveBeenCalledWith(
      'c-1',
      expect.objectContaining({ cover_image_url: 'https://example.com/a.png' })
    );
    expect(
      await screen.findByText('Nie udało się zapisać kursu. Spróbuj ponownie.')
    ).toBeInTheDocument();
    expect(screen.queryByText('raw db message')).not.toBeInTheDocument();
  });

  it.each([
    ['create' as const, mockCreate, 'Utwórz kurs'],
    ['edit' as const, mockUpdate, 'Zapisz zmiany'],
  ])('%s: a lost connection unlocks the form and keeps the text', async (mode, action, button) => {
    action.mockRejectedValue(new TypeError('Failed to fetch'));
    renderPolish(<CourseForm mode={mode} courseId="c-1" />);
    await userEvent.type(screen.getByLabelText('Tytuł kursu'), 'Rytm');
    await userEvent.click(screen.getByRole('button', { name: button }));
    expect(
      await screen.findByText('Nie udało się zapisać kursu. Spróbuj ponownie.')
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: button })).toBeEnabled();
    expect(screen.getByLabelText('Tytuł kursu')).toHaveValue('Rytm');
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('asks before leaving an edited form', async () => {
    renderPolish(<CourseForm mode="edit" courseId="c-1" defaultValues={{ title: 'Stary' }} />);
    await userEvent.type(screen.getByLabelText('Tytuł kursu'), ' x');
    await userEvent.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(await screen.findByText('Wyjść bez zapisu?')).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Wyjdź bez zapisu' }));
    expect(mockPush).toHaveBeenCalledWith('/dashboard/theory/c-1');
  });
});
