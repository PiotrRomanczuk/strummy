/**
 * What the lesson form sends and how it recovers: emptied fields, a request that
 * never reaches the server, a second click while saving.
 *
 * @see components/lessons/form/useLessonFormSubmit.ts
 */
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { createLessonAction, updateLessonAction } from '@/app/actions/lesson-edit';
import { generateRecurringLessons } from '@/app/dashboard/lessons/recurring-actions';
import { LessonForm } from './LessonForm';
import { toast } from 'sonner';

jest.mock('sonner', () => ({ toast: { warning: jest.fn() } }));

jest.mock('@/lib/config/features', () => ({ SHOW_AI_FEATURES: false }));
const push = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh: jest.fn() }) }));
jest.mock('@/app/actions/lesson-edit', () => ({
  createLessonAction: jest.fn(),
  updateLessonAction: jest.fn(),
}));
jest.mock('@/app/dashboard/lessons/recurring-actions', () => ({
  generateRecurringLessons: jest.fn(),
}));

const students = [{ id: 's1', name: 'Anna Kowalska', email: 'anna@example.com' }];
const INITIAL = {
  lessonId: 'l1',
  studentId: 's1',
  title: 'Rozgrzewka',
  notes: 'Barre',
  scheduledAt: '2026-04-30T16:00:00.000Z',
  status: 'SCHEDULED',
  durationMinutes: 45,
  format: 'in_person',
  songIds: [],
};

const type = (label: string | RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const button = (name: string) => screen.getAllByRole('button', { name })[0];

const openEdit = () =>
  renderPolish(<LessonForm mode="edit" students={students} songs={[]} initial={INITIAL} />);

const openCreate = () => {
  renderPolish(<LessonForm mode="create" students={students} songs={[]} />);
  const pills = within(screen.getByRole('group', { name: 'Uczeń' }));
  fireEvent.click(pills.getByRole('button', { name: 'Anna' }));
  type(/^Data/, '2026-12-15');
  type(/^Godzina/, '17:00');
  type('Tytuł', 'Pentatonika');
};

const openSeries = () => {
  openCreate();
  fireEvent.click(screen.getByTestId('lesson-repeat-weekly-checkbox'));
};

beforeEach(() => jest.clearAllMocks());

describe('LessonForm: an emptied title or notes', () => {
  it.each([
    ['emptied', ''],
    ['left with spaces only', '   '],
  ])('is cleared on the saved lesson when %s', async (_case, value) => {
    (updateLessonAction as jest.Mock).mockResolvedValue({ lessonId: 'l1' });
    openEdit();
    type('Tytuł', value);
    type('Notatki', value);
    fireEvent.click(button('Zapisz zmiany'));

    await waitFor(() => expect(updateLessonAction).toHaveBeenCalledTimes(1));
    expect(updateLessonAction).toHaveBeenCalledWith(
      'l1',
      expect.objectContaining({ title: null, notes: null })
    );
  });
});

describe('LessonForm: the request fails before the server answers', () => {
  it.each([
    ['a new lesson', openCreate, createLessonAction, 'Zaplanuj lekcję', { lessonId: 'new' }],
    ['a weekly series', openSeries, generateRecurringLessons, 'Zaplanuj 4 lekcje', { created: 4 }],
    ['an edited lesson', openEdit, updateLessonAction, 'Zapisz zmiany', { lessonId: 'l1' }],
  ])('%s: says so, keeps the form and can be sent again', async (_what, open, action, name, ok) => {
    (action as jest.Mock).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    (action as jest.Mock).mockResolvedValueOnce(ok);
    open();
    type('Tytuł', 'Pentatonika w A');
    fireEvent.click(button(name));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Nie udało się zapisać lekcji. Spróbuj ponownie.'
    );
    expect(button(name)).toBeEnabled();
    expect(screen.getByLabelText('Tytuł')).toHaveValue('Pentatonika w A');
    expect(push).not.toHaveBeenCalled();

    fireEvent.click(button(name));
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('LessonForm: a second click while saving', () => {
  it('sends the lesson once', async () => {
    let answer: (value: unknown) => void = () => undefined;
    (createLessonAction as jest.Mock).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    openCreate();
    const form = document.querySelector('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);

    expect(button('Zapisywanie…')).toBeDisabled();
    answer({ lessonId: 'new' });
    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/lessons/new'));
    expect(createLessonAction).toHaveBeenCalledTimes(1);
  });
});

describe('LessonForm: a lesson saved only in part', () => {
  it('opens the lesson and says what was not saved', async () => {
    (createLessonAction as jest.Mock).mockResolvedValue({
      lessonId: 'new',
      warnings: ['songs_not_saved', 'calendar_not_updated'],
    });
    openCreate();
    fireEvent.click(button('Zaplanuj lekcję'));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/lessons/new'));
    expect(toast.warning).toHaveBeenCalledTimes(2);
    expect(toast.warning).toHaveBeenCalledWith(
      'Lekcja została zapisana, ale utwory nie. Dodaj je w lekcji.',
      expect.anything()
    );
  });

  it('says so for a weekly series, in the plural', async () => {
    (generateRecurringLessons as jest.Mock).mockResolvedValue({
      created: 4,
      lessons: [],
      warnings: ['songs_not_saved', 'calendar_not_updated'],
    });
    openSeries();
    fireEvent.click(button('Zaplanuj 4 lekcje'));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/dashboard/lessons'));
    expect((toast.warning as jest.Mock).mock.calls.map(([text]) => text)).toEqual([
      'Lekcje zostały zapisane, ale utwory nie. Dodaj je w każdej lekcji.',
      'Lekcje zostały zapisane, ale nie wszystkie trafiły do Kalendarza Google.',
    ]);
  });

  it('shows the calendar warning also when the songs keep the form open', async () => {
    (updateLessonAction as jest.Mock).mockResolvedValue({
      error: 'Could not save the songs of the lesson',
      warnings: ['calendar_not_updated'],
    });
    openEdit();
    fireEvent.click(button('Zapisz zmiany'));

    expect(await screen.findByRole('alert')).toHaveTextContent('nie wszystkie zmiany utworów');
    expect(toast.warning).toHaveBeenCalledWith(
      'Lekcja została zapisana, ale Kalendarz Google nie został zaktualizowany.',
      expect.anything()
    );
    expect(push).not.toHaveBeenCalled();
  });
});
