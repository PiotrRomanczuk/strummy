/** What the assignment form fills in by itself: the student it was opened for, and the due date. */
import { fireEvent, screen, within } from '@testing-library/react';

import { createAssignmentAction } from '@/app/actions/assignment-edit';
import { renderPolish } from '@/lib/testing/intl-test-utils';

import { AssignmentCreate } from './AssignmentCreate';

jest.mock('@/lib/config/features', () => ({
  SHOW_AI_FEATURES: false,
  SHOW_ASSIGNMENT_EXTRAS: false,
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('@/app/actions/assignment-edit', () => ({
  createAssignmentAction: jest.fn(),
  updateAssignmentAction: jest.fn(),
}));
jest.mock('@/app/actions/assignment-templates', () => ({ saveAssignmentAsTemplate: jest.fn() }));

const students = [
  { id: 's1', name: 'Emma Stone', email: null },
  { id: 's2', name: 'Liam Fox', email: null },
];
const days = { s1: '2027-01-11', s2: '2027-01-14' };
const mockCreate = jest.mocked(createAssignmentAction);

const open = (props: Partial<React.ComponentProps<typeof AssignmentCreate>> = {}) =>
  renderPolish(
    <AssignmentCreate
      mode="create"
      students={students}
      songs={[]}
      nextLessonDays={days}
      {...props}
    />
  );
const pills = () =>
  within(screen.getByRole('group', { name: 'Uczeń' }))
    .getAllByRole('button')
    .map((pill) => pill.getAttribute('data-student-id'));
const toggle = (id: string) =>
  fireEvent.click(document.querySelector(`button[data-student-id="${id}"]`)!);
const due = () => screen.getByLabelText<HTMLInputElement>('Termin');
const HINT = 'Dzień następnej lekcji ucznia.';

beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => mockCreate.mockReset());

describe('students', () => {
  it('shows everyone when the form opens for nobody', () => {
    open();
    expect(pills()).toEqual(['s1', 's2']);
    expect(screen.queryByRole('button', { name: '+ Więcej uczniów' })).not.toBeInTheDocument();
  });

  it.each([
    ['a lesson', { lesson: { id: 'l1', studentId: 's1' } }],
    ['a student', { defaultStudentId: 's1' }],
  ])('from %s: only that student, the others after a tap', (_from, props) => {
    open(props);
    expect(pills()).toEqual(['s1']);
    fireEvent.click(screen.getByRole('button', { name: '+ Więcej uczniów' }));
    expect(pills()).toEqual(['s1', 's2']);
  });

  it('tells namesakes apart while the others are folded', () => {
    const namesake = { id: 's3', name: 'Emma Fox', email: null };
    open({ defaultStudentId: 's1', students: [...students, namesake] });
    expect(screen.getByRole('button', { name: 'Emma S.' })).toBeInTheDocument();
  });

  it('gives the keyboard to the list once it unfolds', () => {
    open({ defaultStudentId: 's1' });
    fireEvent.click(screen.getByRole('button', { name: '+ Więcej uczniów' }));
    expect(document.activeElement).toBe(document.querySelector('#assignment-student'));
  });

  it('shows everyone again when the only student is taken off', () => {
    open({ defaultStudentId: 's1' });
    toggle('s1');
    expect(pills()).toEqual(['s1', 's2']);
  });
});

describe('due date', () => {
  it("follows the chosen student's next lesson and says so", () => {
    open();
    expect(due()).toHaveValue('');
    toggle('s2');
    expect(due()).toHaveValue('2027-01-14');
    expect(screen.getByText(HINT)).toBeInTheDocument();
  });

  it.each([
    ['s1', 's2'],
    ['s2', 's1'],
  ])('is the earliest next lesson of several students (%s, %s)', (...ids) => {
    open();
    ids.forEach(toggle);
    expect(due()).toHaveValue('2027-01-11');
    expect(screen.getByText('Dzień najwcześniejszej z ich następnych lekcji.')).toBeInTheDocument();
  });

  it.each(['2027-02-01', ''])('keeps %p once the teacher set it', (value) => {
    open({ defaultStudentId: 's1' });
    fireEvent.change(due(), { target: { value } });
    toggle('s1');
    toggle('s2');
    expect(due()).toHaveValue(value);
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it('is empty for a student without a planned lesson', () => {
    open({ defaultStudentId: 's1', nextLessonDays: {} });
    expect(due()).toHaveValue('');
    expect(screen.queryByText(HINT)).not.toBeInTheDocument();
  });

  it('is not suggested on edit', () => {
    const initial = { assignmentId: 'a1', studentId: 's1', title: 'Gamy', description: null };
    open({ mode: 'edit', initial: { ...initial, dueDate: null, songId: null } });
    expect(due()).toHaveValue('');
  });

  it('stays the same for whoever is left after a partly failed send', async () => {
    mockCreate.mockResolvedValueOnce({ assignmentId: 'a1' }).mockResolvedValue({ error: 'failed' });
    open();
    toggle('s1');
    toggle('s2');
    fireEvent.change(screen.getByLabelText('Co ma zrobić'), { target: { value: 'Gamy' } });
    fireEvent.click(screen.getByRole('button', { name: 'Wyślij zadanie' }));
    const problem = await screen.findByText(/uczeń już je dostał/);
    // Next to the button that was pressed, not above the form.
    expect(problem.closest('form')).not.toBeNull();
    expect(due()).toHaveValue('2027-01-11');
    expect(mockCreate.mock.calls.map(([values]) => values.dueDate)).toEqual([
      '2027-01-11',
      '2027-01-11',
    ]);
  });
});
