/** "Quick assign" beside the homework list: choose students, describe the task, send. */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createAssignmentAction } from '@/app/actions/assignment-edit';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';

import { QuickAssign } from './QuickAssign';

const mockFlags = { extras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));
jest.mock('@/app/actions/assignment-edit', () => ({
  createAssignmentAction: jest.fn(),
  updateAssignmentAction: jest.fn(),
}));
jest.mock('@/app/actions/assignment-templates', () => ({ saveAssignmentAsTemplate: jest.fn() }));

const students = [
  { id: 's1', name: 'Emma Stone', email: null },
  { id: 's2', name: null, email: 'liam@example.com' },
];
const mockCreate = jest.mocked(createAssignmentAction);

const add = async (name: string) => {
  await userEvent.click(screen.getByTestId('quick-assign-add-student'));
  await userEvent.click(await screen.findByRole('option', { name }));
};
const describeTask = (value: string) =>
  fireEvent.change(screen.getByLabelText('Task description'), { target: { value } });
const send = () => screen.getByRole('button', { name: 'Send assignment' });

// Radix Select asks the pointer for things jsdom does not have.
beforeAll(() => {
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.setPointerCapture = () => undefined;
  window.HTMLElement.prototype.releasePointerCapture = () => undefined;
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
});

beforeEach(() => {
  mockFlags.extras = false;
  mockPush.mockClear();
  mockRefresh.mockClear();
  mockCreate.mockReset();
});

it('sends the homework to one student and opens it', async () => {
  mockFlags.extras = true;
  mockCreate.mockResolvedValue({ assignmentId: 'a1' });
  renderWithIntl(<QuickAssign students={students} songs={[]} />);
  await add('Emma Stone');
  describeTask('Spider exercise at 80 bpm\nThen 90 bpm');
  fireEvent.change(screen.getByLabelText('Due'), { target: { value: '2026-12-31' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Video' }));
  fireEvent.click(send());

  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/assignments/a1'));
  expect(mockCreate.mock.calls).toEqual([
    [
      {
        studentId: 's1',
        title: 'Spider exercise at 80 bpm',
        description: 'Spider exercise at 80 bpm\nThen 90 bpm',
        dueDate: '2026-12-31',
        songId: null,
        checklist: [],
        chordDrillChordIds: [],
        dailyTargetMinutes: null,
        submissionType: 'video',
      },
    ],
  ]);
});

it('offers a chosen student no more, and offers them again once removed', async () => {
  renderWithIntl(<QuickAssign students={students} songs={[]} />);
  await add('liam@example.com');
  await userEvent.click(screen.getByTestId('quick-assign-add-student'));
  expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Emma Stone']);
  await userEvent.keyboard('{Escape}');

  fireEvent.click(screen.getByRole('button', { name: 'Remove liam@example.com' }));
  await userEvent.click(screen.getByTestId('quick-assign-add-student'));
  expect(screen.getAllByRole('option')).toHaveLength(2);
});

it('says what is missing, in the language of the page, and sends nothing', () => {
  renderPolish(<QuickAssign students={students} songs={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Wyślij zadanie' }));
  expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toEqual([
    'Wybierz ucznia.',
    'Wybierz utwór albo opisz zadanie.',
  ]);
  expect(mockCreate).not.toHaveBeenCalled();
});

// Sending to several students returns to the list, where this card already is:
// it stays on the screen with everything still filled in.
it('after sending to several students, another click does not send it to them again', async () => {
  mockCreate.mockResolvedValue({ assignmentId: 'a1' });
  renderWithIntl(<QuickAssign students={students} songs={[]} />);
  await add('Emma Stone');
  await add('liam@example.com');
  describeTask('Scales');
  fireEvent.click(send());

  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/assignments'));
  expect(mockRefresh).toHaveBeenCalled();
  await waitFor(() => expect(send()).toBeEnabled());
  expect(screen.queryByRole('button', { name: /^Remove/ })).not.toBeInTheDocument();

  fireEvent.click(send());
  expect(mockCreate).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('alert')).toHaveTextContent('Choose a student.');
});

it('without the extras asks for no target and no submission type, and sends the defaults', async () => {
  mockCreate.mockResolvedValue({ assignmentId: 'a1' });
  renderWithIntl(<QuickAssign students={students} songs={[]} />);
  expect(screen.queryByLabelText('Daily target')).not.toBeInTheDocument();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  await add('Emma Stone');
  describeTask('Scales');
  fireEvent.click(send());

  await waitFor(() => expect(mockCreate).toHaveBeenCalled());
  expect(mockCreate.mock.calls[0][0]).toMatchObject({
    dailyTargetMinutes: null,
    submissionType: 'self_report',
  });
});

it('without a song and a task puts the focus on the song', async () => {
  renderWithIntl(<QuickAssign students={students} songs={[]} />);
  await add('Emma Stone');
  fireEvent.click(send());
  expect(document.activeElement).toBe(document.querySelector('#assignment-song'));
  expect(mockCreate).not.toHaveBeenCalled();
});
