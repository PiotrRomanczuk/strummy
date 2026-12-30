/** The assignment form with SHOW_ASSIGNMENT_EXTRAS off: what is hidden, and what an edit keeps. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { createAssignmentAction, updateAssignmentAction } from '@/app/actions/assignment-edit';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';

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

const students = [{ id: 's1', name: 'Emma Stone', email: null }];
const template = {
  id: 't1',
  title: 'Weekly scales',
  description: null,
  checklist: [],
} as unknown as NonNullable<React.ComponentProps<typeof AssignmentCreate>['templates']>[number];
const initial = {
  assignmentId: 'a1',
  studentId: 's1',
  title: 'Scales',
  description: null,
  dueDate: null,
  songId: null,
  checklist: [{ id: 'c1', text: 'Left hand', done: false }],
  chordIds: ['Em7', 'G'],
  dailyTargetMinutes: 20,
  submissionType: 'audio',
} as const;
const edit = () => (
  <AssignmentCreate
    mode="edit"
    students={students}
    songs={[]}
    initial={{ ...initial, checklist: [...initial.checklist], chordIds: [...initial.chordIds] }}
  />
);
const submit = () => fireEvent.click(screen.getByTestId('assignment-submit'));

beforeEach(() => jest.clearAllMocks());

it('offers the core fields only, numbered without a gap', () => {
  renderWithIntl(
    <AssignmentCreate mode="create" students={students} songs={[]} templates={[template]} />
  );
  fireEvent.click(screen.getByRole('button', { name: /^Expand/ }));

  for (const label of [/^Song \/ drill/, 'Task description', 'Due date', 'Title']) {
    expect(screen.getByLabelText(label)).toBeVisible();
  }
  expect(screen.getByRole('button', { name: '+ Add checklist item' })).toBeVisible();
  expect(screen.queryByLabelText('Daily target')).not.toBeInTheDocument();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  expect(screen.queryByText(/template/i)).not.toBeInTheDocument();
  expect(screen.getAllByText(/^[IV]+ · /).map((el) => el.textContent)).toEqual([
    'I · WHO',
    'II · WHAT',
    'III · WHEN',
    'IV · EXTRAS',
  ]);
});

it('sends no target and a self-report for new homework', async () => {
  jest.mocked(createAssignmentAction).mockResolvedValue({ assignmentId: 'a1' });
  renderWithIntl(<AssignmentCreate mode="create" students={students} songs={[]} />);
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Student' })).getByRole('button', { name: 'Emma' })
  );
  fireEvent.change(screen.getByLabelText('Task description'), { target: { value: 'Scales' } });
  submit();

  await waitFor(() => expect(createAssignmentAction).toHaveBeenCalled());
  expect(jest.mocked(createAssignmentAction).mock.calls[0][0]).toMatchObject({
    dailyTargetMinutes: null,
    submissionType: 'self_report',
  });
});

it('keeps the stored target and submission type when the homework is edited', async () => {
  jest.mocked(updateAssignmentAction).mockResolvedValue({ assignmentId: 'a1' });
  renderWithIntl(edit());
  fireEvent.change(screen.getByLabelText('Task description'), { target: { value: 'Slower' } });
  submit();

  await waitFor(() => expect(updateAssignmentAction).toHaveBeenCalled());
  expect(jest.mocked(updateAssignmentAction).mock.calls[0][1]).toMatchObject({
    description: 'Slower',
    dailyTargetMinutes: 20,
    submissionType: 'audio',
  });
});

it('mentions neither the template, the target nor the submission type on edit', () => {
  renderPolish(edit());
  expect(screen.getByText('1 krok · 2 akordy')).toBeInTheDocument();
  expect(screen.getByText(/^W edycji nie zmienia się ucznia\./)).toBeInTheDocument();
  expect(screen.queryByText(/min\/dzień|szablon|nagranie audio/i)).not.toBeInTheDocument();
});
