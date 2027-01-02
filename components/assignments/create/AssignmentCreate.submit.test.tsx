/**
 * Sending the assignment form when something goes wrong on the way: nobody gets
 * the same homework twice, and the form never stays locked. Also what stops the
 * form, and the title it saves.
 *
 * The fields themselves are covered in AssignmentCreate.core.test.tsx.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

import { createAssignmentAction, updateAssignmentAction } from '@/app/actions/assignment-edit';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { AssignmentCreate } from './AssignmentCreate';

jest.mock('@/lib/config/features', () => ({ SHOW_AI_FEATURES: false }));
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: jest.fn() }),
}));
jest.mock('@/app/actions/assignment-edit', () => ({
  createAssignmentAction: jest.fn(),
  updateAssignmentAction: jest.fn(),
}));
jest.mock('@/app/actions/assignment-templates', () => ({ saveAssignmentAsTemplate: jest.fn() }));

const students = [
  { id: 's1', name: 'Emma Stone', email: null },
  { id: 's2', name: 'Liam Fox', email: null },
  { id: 's3', name: 'Noah Reed', email: null },
];
const offline = () => Promise.reject(new Error('Failed to fetch'));
const mockCreate = jest.mocked(createAssignmentAction);
const mockUpdate = jest.mocked(updateAssignmentAction);
const sentTo = () => mockCreate.mock.calls.map(([values]) => values.studentId);

const pill = (name: string) =>
  within(screen.getByRole('group', { name: 'Student' })).getByRole('button', {
    name: (accessibleName) => accessibleName === name,
  });
const submit = () => screen.getByTestId('assignment-submit');

/** A new assignment for these students, ready to send. */
const fillNew = (...names: string[]) => {
  renderWithIntl(<AssignmentCreate mode="create" students={students} songs={[]} />);
  for (const name of names) fireEvent.click(pill(name));
  fireEvent.change(screen.getByLabelText('What to do'), { target: { value: 'Scales' } });
};
const openEdit = (title = 'Scales') =>
  renderWithIntl(
    <AssignmentCreate
      mode="edit"
      students={students}
      songs={[]}
      initial={{
        assignmentId: 'a1',
        studentId: 's1',
        title,
        description: null,
        dueDate: null,
        songId: null,
      }}
    />
  );

const mockScroll = jest.fn();
beforeAll(() => {
  window.HTMLElement.prototype.scrollIntoView = mockScroll;
});
beforeEach(() => {
  mockScroll.mockClear();
  mockPush.mockClear();
  mockCreate.mockReset();
  mockUpdate.mockReset();
});

describe('a request that never reaches the server', () => {
  it.each([
    ['sending', () => fillNew('Emma'), mockCreate, 'Send assignment'],
    ['saving an edit', () => openEdit(), mockUpdate, 'Save changes'],
  ])('%s: says so and gives the form back', async (_what, open, action, label) => {
    action.mockImplementation(offline);
    open();
    fireEvent.click(submit());

    expect(await screen.findByText('Saving failed. Please try again.')).toBeInTheDocument();
    expect(submit()).toBeEnabled();
    expect(submit()).toHaveTextContent(label);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('a send the server refuses', () => {
  it('says so, keeps what was typed and stays on the page', async () => {
    mockCreate.mockResolvedValue({ error: 'failed' });
    fillNew('Emma');
    fireEvent.click(submit());

    const title = await screen.findByText('Could not save the assignment.');
    expect(title.closest('[role="alert"]')).toHaveTextContent('Saving failed. Please try again.');
    expect(screen.getByLabelText('What to do')).toHaveValue('Scales');
    expect(submit()).toBeEnabled();
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('a batch that stops half-way', () => {
  it.each([
    ['is refused', () => Promise.resolve({ error: 'failed' as const })],
    ['never reaches the server', offline],
  ])('when the second one %s, a retry skips the student who has it', async (_what, second) => {
    mockCreate
      .mockResolvedValueOnce({ assignmentId: 'a-emma' })
      .mockImplementationOnce(second)
      .mockResolvedValue({ assignmentId: 'later' });
    fillNew('Emma', 'Liam', 'Noah');
    fireEvent.click(submit());

    expect(
      await screen.findByText(/1 student already has it and is no longer selected\./)
    ).toBeInTheDocument();
    expect(pill('Emma')).toHaveAttribute('aria-pressed', 'false');
    expect(pill('Liam')).toHaveAttribute('aria-pressed', 'true');
    expect(mockPush).not.toHaveBeenCalled();

    fireEvent.click(submit());
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(sentTo()).toEqual(['s1', 's2', 's2', 's3']);
  });

  it("only the lesson's own student gets homework on that lesson", async () => {
    mockCreate.mockResolvedValue({ assignmentId: 'a1' });
    renderWithIntl(
      <AssignmentCreate
        mode="create"
        students={students}
        songs={[]}
        lesson={{ id: 'l1', studentId: 's1' }}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: '+ More students' }));
    fireEvent.click(pill('Liam'));
    fireEvent.change(screen.getByLabelText('What to do'), { target: { value: 'Scales' } });
    fireEvent.click(submit());
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(mockCreate.mock.calls.map(([v]) => [v.studentId, v.lessonId])).toEqual([
      ['s1', 'l1'],
      ['s2', undefined],
    ]);
  });

  it('says nothing about others when the very first one fails', async () => {
    mockCreate.mockResolvedValueOnce({ error: 'not_your_student' });
    fillNew('Emma', 'Liam');
    fireEvent.click(submit());

    await screen.findByText('You can only assign work to your own students.');
    expect(screen.queryByText(/already has it/)).not.toBeInTheDocument();
    expect(pill('Emma')).toHaveAttribute('aria-pressed', 'true');
    // Nothing is sent after the refusal.
    expect(sentTo()).toEqual(['s1']);
    expect(mockPush).not.toHaveBeenCalled();
  });
});

describe('a field that stops the form', () => {
  it('with nothing filled in, both are named and the student field gets the focus', () => {
    renderWithIntl(<AssignmentCreate mode="create" students={students} songs={[]} />);
    fireEvent.click(submit());

    expect(screen.getByText('Choose at least one student.')).toBeInTheDocument();
    expect(screen.getByText('Pick a song or describe the task.')).toBeInTheDocument();
    expect(document.activeElement).toBe(document.querySelector('#assignment-student'));
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('with no song and no task, the task field gets the focus', () => {
    fillNew('Emma');
    fireEvent.change(screen.getByLabelText('What to do'), { target: { value: ' ' } });
    fireEvent.click(submit());
    expect(screen.getByLabelText('What to do')).toHaveFocus();
    expect(mockCreate).not.toHaveBeenCalled();
  });

  it('an empty step in the folded extras is shown before it gets the focus', () => {
    fillNew('Emma');
    fireEvent.click(screen.getByRole('button', { name: 'Title, checklist & drills' }));
    fireEvent.click(screen.getByRole('button', { name: '+ Add checklist item' }));
    const step = screen.getByLabelText('Checklist item 1');
    fireEvent.click(screen.getByRole('button', { name: 'Title, checklist & drills' }));
    expect(step).not.toBeVisible();

    // A browser ignores focus() on a field that is still hidden; jsdom does not.
    const hiddenOnFocus = jest.fn();
    step.addEventListener('focus', () => hiddenOnFocus(step.closest('[hidden]') !== null));
    fireEvent.click(submit());

    expect(step).toBeVisible();
    expect(screen.getByText('Enter the step text or remove the item.')).toBeInTheDocument();
    expect(hiddenOnFocus).toHaveBeenCalledWith(false);
    // Out from behind the bar at the bottom of a phone.
    expect(mockScroll.mock.contexts).toEqual([step]);
    expect(mockCreate).not.toHaveBeenCalled();
    // Filling it in clears the error; the section stays open.
    fireEvent.change(step, { target: { value: 'C–G' } });
    expect(step).toBeVisible();
  });
});

describe('while the next page is loading', () => {
  it.each([
    ['one student', ['Emma'], ['s1'], '/dashboard/assignments/a1'],
    ['several students', ['Emma', 'Liam'], ['s1', 's2'], '/dashboard/assignments'],
  ])('a second click does not send it again (%s)', async (_who, names, ids, next) => {
    mockCreate.mockResolvedValue({ assignmentId: 'a1' });
    fillNew(...names);
    fireEvent.click(submit());
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith(next));

    expect(submit()).toBeDisabled();
    fireEvent.click(submit());
    expect(sentTo()).toEqual(ids);
  });

  it('an edit is not saved twice either', async () => {
    mockUpdate.mockResolvedValue({ assignmentId: 'a1' });
    openEdit();
    fireEvent.click(submit());
    await waitFor(() => expect(mockPush).toHaveBeenCalled());
    expect(submit()).toBeDisabled();
  });
});

describe('the title that is saved', () => {
  it('is the first line of the task when there is no title and no song', async () => {
    mockCreate.mockResolvedValue({ assignmentId: 'a1' });
    fillNew('Emma');
    fireEvent.change(screen.getByLabelText('What to do'), {
      target: { value: 'Spider exercise at 80 bpm\nThen 90 bpm' },
    });
    fireEvent.click(submit());

    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    expect(mockCreate.mock.calls[0][0]).toMatchObject({
      title: 'Spider exercise at 80 bpm',
      songId: null,
    });
  });

  it('is the typed one in full, up to the 200 characters a title may have', async () => {
    mockUpdate.mockResolvedValue({ assignmentId: 'a1' });
    const title = 'T'.repeat(200);
    openEdit(title);
    expect(screen.getByDisplayValue(title)).toHaveAttribute('maxLength', '200');
    fireEvent.click(submit());

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(mockUpdate.mock.calls[0][1].title).toBe(title);
  });

  it('is cut at 120 characters when it comes from the task, never through an emoji', async () => {
    mockCreate.mockResolvedValue({ assignmentId: 'a1' });
    fillNew('Emma');
    fireEvent.change(screen.getByLabelText('What to do'), {
      target: { value: `${'a'.repeat(119)}🎸 and the rest of a long first line` },
    });
    fireEvent.click(submit());

    await waitFor(() => expect(mockCreate).toHaveBeenCalled());
    expect(mockCreate.mock.calls[0][0].title).toBe(`${'a'.repeat(119)}🎸`);
  });
});
