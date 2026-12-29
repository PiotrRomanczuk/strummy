/**
 * Design v2 lesson form: payload sent to the actions stays exactly as before,
 * the weekly-series date list and button label, the read-only student and the
 * status switch on edit, Polish error text and the empty-library link.
 *
 * @see components/lessons/form/LessonForm.tsx
 */
import { screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish } from '@/lib/testing/intl-test-utils';
import { LessonForm } from './LessonForm';
import { lessonErrorRefs } from './lesson-form-errors.helpers';
import { createLessonAction, updateLessonAction } from '@/app/actions/lesson-edit';
import { generateRecurringLessons } from '@/app/dashboard/lessons/recurring-actions';

jest.mock('@/lib/config/features', () => ({
  SHOW_AI_FEATURES: false,
  SHOW_LESSON_EXTRAS: true, // the live preview is asserted below
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('@/app/actions/lesson-edit', () => ({
  createLessonAction: jest.fn(),
  updateLessonAction: jest.fn(),
}));
jest.mock('@/app/dashboard/lessons/recurring-actions', () => ({
  generateRecurringLessons: jest.fn(),
}));

const students = [
  { id: 's1', name: 'Anna Kowalska', email: 'anna@example.com' },
  { id: 's2', name: 'Marek Nowak', email: null },
];
const songs = [{ id: 'sg1', title: 'Wonderwall', author: 'Oasis', musicalKey: 'G' }];

const EDIT_INITIAL = {
  lessonId: 'l1',
  studentId: 's2',
  title: 'Rozgrzewka',
  notes: 'Barre',
  scheduledAt: '2026-04-30T16:00:00.000Z',
  status: 'IN_PROGRESS',
  durationMinutes: 60,
  format: 'video',
  songIds: ['sg1'],
};

// 15 Dec 2026 is a Tuesday.
const DATE = '2026-12-15';
const TIME = '17:00';
const SCHEDULED_AT = new Date(`${DATE}T${TIME}`).toISOString();

const pick = (name: string) =>
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Uczeń' })).getByRole('button', { name })
  );
const fillWhen = () => {
  fireEvent.change(screen.getByLabelText(/^Data/), { target: { value: DATE } });
  fireEvent.change(screen.getByLabelText(/^Godzina/), { target: { value: TIME } });
};
const submit = (name: string) => fireEvent.click(screen.getAllByRole('button', { name })[0]);

beforeEach(() => jest.clearAllMocks());

describe('LessonForm v2: payload sent to the actions is unchanged', () => {
  it('createLessonAction gets exactly the lesson values', async () => {
    (createLessonAction as jest.Mock).mockResolvedValue({ lessonId: 'new' });
    renderPolish(<LessonForm mode="create" students={students} songs={songs} />);

    pick('Anna');
    fillWhen();
    submit('Zaplanuj lekcję');

    await waitFor(() => expect(createLessonAction).toHaveBeenCalledTimes(1));
    expect(createLessonAction).toHaveBeenCalledWith({
      studentId: 's1',
      studentEmail: undefined,
      title: undefined,
      notes: undefined,
      scheduledAt: SCHEDULED_AT,
      status: 'SCHEDULED',
      durationMinutes: 45,
      format: 'in_person',
      songIds: [],
    });
    expect(generateRecurringLessons).not.toHaveBeenCalled();
  });

  it('generateRecurringLessons gets exactly the series values', async () => {
    (generateRecurringLessons as jest.Mock).mockResolvedValue({ success: true, created: 6 });
    renderPolish(<LessonForm mode="create" students={students} songs={songs} />);

    pick('Anna');
    fillWhen();
    fireEvent.click(screen.getByTestId('lesson-repeat-weekly-checkbox'));
    fireEvent.change(screen.getByTestId('lesson-repeat-weeks-select'), { target: { value: '6' } });
    submit('Zaplanuj 6 lekcji');

    await waitFor(() => expect(generateRecurringLessons).toHaveBeenCalledTimes(1));
    expect(generateRecurringLessons).toHaveBeenCalledWith({
      studentId: 's1',
      dayOfWeek: 2,
      time: TIME,
      weeks: 6,
      startDate: SCHEDULED_AT,
      titleTemplate: undefined,
      songIds: [],
      durationMinutes: 45,
      format: 'in_person',
      notes: undefined,
      status: 'SCHEDULED',
    });
    expect(createLessonAction).not.toHaveBeenCalled();
  });

  it('updateLessonAction gets the lesson id and the edited values', async () => {
    (updateLessonAction as jest.Mock).mockResolvedValue({ lessonId: 'l1' });
    renderPolish(
      <LessonForm mode="edit" students={students} songs={songs} initial={EDIT_INITIAL} />
    );

    fireEvent.click(
      within(screen.getByRole('group', { name: 'Status' })).getByRole('button', {
        name: 'Zakończona',
      })
    );
    submit('Zapisz zmiany');

    await waitFor(() => expect(updateLessonAction).toHaveBeenCalledTimes(1));
    expect(updateLessonAction).toHaveBeenCalledWith('l1', {
      studentId: 's2',
      studentEmail: undefined,
      title: 'Rozgrzewka',
      notes: 'Barre',
      scheduledAt: EDIT_INITIAL.scheduledAt,
      status: 'COMPLETED',
      durationMinutes: 60,
      format: 'video',
      songIds: ['sg1'],
      openedSongIds: ['sg1'],
    });
  });

  // The lesson can have changed since: the action compares the two lists.
  it('an edit sends the songs the form was opened with beside the chosen ones', async () => {
    (updateLessonAction as jest.Mock).mockResolvedValue({ lessonId: 'l1' });
    renderPolish(
      <LessonForm
        mode="edit"
        students={students}
        songs={[
          ...songs,
          { id: 'sg2', title: 'Blackbird', author: 'The Beatles', musicalKey: 'G' },
        ]}
        initial={EDIT_INITIAL}
      />
    );

    fireEvent.click(screen.getByRole('checkbox', { name: /Blackbird/ }));
    submit('Zapisz zmiany');

    await waitFor(() =>
      expect(updateLessonAction).toHaveBeenCalledWith(
        'l1',
        expect.objectContaining({ songIds: ['sg1', 'sg2'], openedSongIds: ['sg1'] })
      )
    );
  });
});

describe('LessonForm v2: weekly series', () => {
  it.each([4, 6, 8, 12])('lists %i dates, seven days apart, and labels the button', (weeks) => {
    renderPolish(<LessonForm mode="create" students={students} songs={songs} />);
    fillWhen();
    fireEvent.click(screen.getByTestId('lesson-repeat-weekly-checkbox'));
    fireEvent.change(screen.getByTestId('lesson-repeat-weeks-select'), {
      target: { value: String(weeks) },
    });

    const list = screen.getByTestId('lesson-repeat-dates');
    const dates = within(list)
      .getByText(/^\d\d\.\d\d( · \d\d\.\d\d)*$/)
      .textContent!.split(' · ');
    expect(dates).toHaveLength(weeks);
    expect(dates.slice(0, 4)).toEqual(['15.12', '22.12', '29.12', '05.01'].slice(0, weeks));
    expect(list).toHaveTextContent('wtorki 17:00');

    const noun = weeks === 4 ? 'lekcje' : 'lekcji';
    expect(screen.getAllByRole('button', { name: `Zaplanuj ${weeks} ${noun}` })[0]).toBeVisible();
    expect(screen.getByText('co tydzień × ' + weeks)).toBeInTheDocument();
  });

  it('asks for a date before listing dates, and goes back to one lesson', () => {
    renderPolish(<LessonForm mode="create" students={students} songs={songs} />);
    fireEvent.click(screen.getByTestId('lesson-repeat-weekly-checkbox'));
    expect(screen.getByTestId('lesson-repeat-dates')).toHaveTextContent(
      'Wybierz datę i godzinę, aby zobaczyć terminy.'
    );

    fireEvent.click(screen.getByRole('button', { name: 'Jednorazowa' }));
    expect(screen.queryByTestId('lesson-repeat-dates')).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Zaplanuj lekcję' })[0]).toBeInTheDocument();
  });
});

describe('LessonForm v2: edit mode', () => {
  it('shows the student read-only with the reason, and a four-way status', () => {
    renderPolish(
      <LessonForm mode="edit" students={students} songs={songs} initial={EDIT_INITIAL} />
    );

    const locked = screen.getByTestId('lesson-student-locked');
    expect(locked).toHaveTextContent('Marek Nowak');
    expect(locked).toHaveTextContent(
      'Ucznia nie można zmienić. Odwołaj tę lekcję i zaplanuj nową.'
    );
    expect(within(locked).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('lesson-repeat-weekly-checkbox')).not.toBeInTheDocument();

    const status = within(screen.getByRole('group', { name: 'Status' })).getAllByRole('button');
    expect(status.map((b) => b.textContent)).toEqual([
      'Zaplanowana',
      'W trakcie',
      'Zakończona',
      'Odwołana',
    ]);
    expect(status.map((b) => b.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
  });

  it('writes the preview in Polish', () => {
    renderPolish(
      <LessonForm mode="edit" students={students} songs={songs} initial={EDIT_INITIAL} />
    );
    expect(screen.getByText('Podgląd')).toBeInTheDocument();
    expect(screen.getByText(/czwartek, 30 kwietnia 2026/)).toBeInTheDocument();
  });
});

describe('LessonForm v2: Polish error text', () => {
  const cases: [string, string][] = [
    ['Unauthorized', 'Sesja wygasła. Zaloguj się ponownie.'],
    ['Only teachers and admins can create lessons', 'Tylko nauczyciel może planować lekcje.'],
    ['Only admins and teachers can create lessons', 'Tylko nauczyciel może planować lekcje.'],
    [
      'You can only schedule lessons with your own students',
      'Możesz planować lekcje tylko ze swoimi uczniami.',
    ],
    ['Failed to create lesson', 'Nie udało się zapisać lekcji. Spróbuj ponownie.'],
    ['new row violates row-level security', 'Nie udało się zapisać lekcji. Spróbuj ponownie.'],
    ['Validation.durationMinLength', 'Czas trwania musi wynosić co najmniej 15 minut.'],
    ['Validation error: Validation.weeksRange', 'Liczba tygodni musi wynosić od 1 do 52.'],
  ];

  it.each(cases)('maps "%s"', async (serverMessage, shown) => {
    (createLessonAction as jest.Mock).mockResolvedValue({ error: serverMessage });
    renderPolish(<LessonForm mode="create" students={students} songs={songs} />);
    pick('Anna');
    fillWhen();
    submit('Zaplanuj lekcję');

    expect(await screen.findByRole('alert')).toHaveTextContent(shown);
  });

  it('maps a missing lesson on edit', async () => {
    (updateLessonAction as jest.Mock).mockResolvedValue({ error: 'Lesson not found' });
    renderPolish(
      <LessonForm mode="edit" students={students} songs={songs} initial={EDIT_INITIAL} />
    );
    submit('Zapisz zmiany');
    expect(await screen.findByRole('alert')).toHaveTextContent('Nie znaleziono lekcji.');
  });

  it('keeps unknown messages away from the user', () => {
    expect(lessonErrorRefs('duplicate key value violates unique constraint')).toEqual([
      { namespace: 'Lessons', key: 'errorSaveFailed' },
    ]);
  });
});

describe('LessonForm v2: empty song library', () => {
  it('points to the new-song page', () => {
    renderPolish(<LessonForm mode="create" students={students} songs={[]} />);
    expect(
      screen.getByText('Brak utworów w bibliotece — najpierw dodaj jeden w Utworach.')
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dodaj utwór' })).toHaveAttribute(
      'href',
      '/dashboard/songs/new'
    );
  });
});
