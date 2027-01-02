/**
 * The assignment form's fields: what it shows and sends with the extras and the
 * AI helper off (as shipped) and on. Validation and failed sends are in
 * AssignmentCreate.submit.test.tsx.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createAssignmentAction, updateAssignmentAction } from '@/app/actions/assignment-edit';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';

import { AssignmentCreate } from './AssignmentCreate';

const mockFlags = { extras: false, ai: false };
jest.mock('@/lib/config/features', () => ({
  get SHOW_AI_FEATURES() {
    return mockFlags.ai;
  },
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: jest.fn() }),
}));
jest.mock('@/app/actions/assignment-edit', () => ({
  createAssignmentAction: jest.fn(),
  updateAssignmentAction: jest.fn(),
}));
jest.mock('@/app/actions/assignment-templates', () => ({ saveAssignmentAsTemplate: jest.fn() }));
const mockStart = jest.fn();
jest.mock('@/app/actions/ai', () => ({ generateAssignmentStream: jest.fn() }));
jest.mock('@/hooks/useAIStream', () => ({
  useAIStream: () => ({ content: '', isStreaming: false, isError: false, start: mockStart }),
}));

// The song picker opens in a Radix popover, whose positioning work in jsdom took
// each test that picks a song past the timeout on CI. SongSelect has its own
// tests, so the popover renders inline here: the trigger toggles the content.
jest.mock('@/components/ui/popover', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  type RootProps = {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: React.ReactNode;
  };
  const Ctx = React.createContext<RootProps | null>(null);
  return {
    Popover: (props: RootProps) =>
      React.createElement(Ctx.Provider, { value: props }, props.children),
    PopoverTrigger: ({ children }: { children: React.ReactElement<{ onClick?: () => void }> }) => {
      const root = React.useContext(Ctx)!;
      return React.cloneElement(children, { onClick: () => root.onOpenChange(!root.open) });
    },
    PopoverContent: ({ children }: { children: React.ReactNode }) =>
      React.useContext(Ctx)?.open ? React.createElement('div', { role: 'dialog' }, children) : null,
  };
});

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
const edit = (dueDate: string | null = null) => (
  <AssignmentCreate
    mode="edit"
    students={students}
    songs={[]}
    initial={{
      ...initial,
      dueDate,
      checklist: [...initial.checklist],
      chordIds: [...initial.chordIds],
    }}
  />
);
const submit = () => fireEvent.click(screen.getByTestId('assignment-submit'));
const pickEmma = () =>
  fireEvent.click(
    within(screen.getByRole('group', { name: 'Student' })).getByRole('button', { name: 'Emma' })
  );
const songs = [{ id: 'g1', title: 'Wonderwall', author: 'Oasis' }];
const pickSong = () => {
  fireEvent.click(screen.getByLabelText(/^Song/));
  fireEvent.click(screen.getByRole('option', { name: /Wonderwall/ }));
};
const renderNew = () =>
  renderWithIntl(<AssignmentCreate mode="create" students={students} songs={songs} />);

beforeAll(() => {
  window.HTMLElement.prototype.hasPointerCapture = () => false;
  window.HTMLElement.prototype.releasePointerCapture = () => undefined;
  window.HTMLElement.prototype.scrollIntoView = () => undefined;
});
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(mockFlags, { extras: false, ai: false });
});

it('offers the core fields only, without section numbers or a preview', () => {
  renderWithIntl(
    <AssignmentCreate mode="create" students={students} songs={[]} templates={[template]} />
  );
  const extras = screen.getByRole('button', { name: 'Title, checklist & drills' });
  expect(extras).toHaveAttribute('aria-expanded', 'false');
  // Folded, not unmounted: the title still belongs to the form.
  expect(screen.getByLabelText('Title')).not.toBeVisible();
  fireEvent.click(extras);
  expect(extras).toHaveAttribute('aria-expanded', 'true');
  expect(screen.queryByTestId('assignment-notes-ai')).not.toBeInTheDocument();

  for (const label of [/^Song/, 'What to do', 'Due date', 'Title']) {
    expect(screen.getByLabelText(label)).toBeVisible();
  }
  expect(screen.getByRole('button', { name: '+ Add checklist item' })).toBeVisible();
  expect(screen.queryByLabelText('Daily target')).not.toBeInTheDocument();
  expect(screen.queryByRole('radio')).not.toBeInTheDocument();
  expect(screen.queryByText(/template/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/^[IV]+ · /)).not.toBeInTheDocument();
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
});

it('sends no target and a self-report for new homework', async () => {
  jest.mocked(createAssignmentAction).mockResolvedValue({ assignmentId: 'a1' });
  renderWithIntl(<AssignmentCreate mode="create" students={students} songs={[]} />);
  pickEmma();
  fireEvent.change(screen.getByLabelText('What to do'), { target: { value: 'Scales' } });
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
  fireEvent.change(screen.getByLabelText('What to do'), { target: { value: 'Slower' } });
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
  expect(screen.getByText('Dla: Emma Stone')).toBeInTheDocument();
  expect(screen.queryByText(/min\/dzień|szablon|nagranie audio/i)).not.toBeInTheDocument();
});

it('titles homework after the song when no title is typed, and opens it once sent', async () => {
  jest.mocked(createAssignmentAction).mockResolvedValue({ assignmentId: 'new-assignment-id' });
  renderNew();
  pickEmma();
  pickSong();
  fireEvent.change(screen.getByLabelText('Due date'), { target: { value: '2026-04-30' } });
  submit();

  await waitFor(() => expect(mockPush).toHaveBeenCalled());
  expect(jest.mocked(createAssignmentAction).mock.calls[0][0]).toMatchObject({
    studentId: 's1',
    title: 'Wonderwall',
    songId: 'g1',
    dueDate: '2026-04-30',
  });
  expect(mockPush).toHaveBeenCalledWith('/dashboard/assignments/new-assignment-id');
});

it('counts the description characters once the limit is near', () => {
  renderNew();
  const task = screen.getByLabelText('What to do');
  fireEvent.change(task, { target: { value: 'abcd' } });
  expect(screen.queryByText('4 / 2000')).not.toBeInTheDocument();
  fireEvent.change(task, { target: { value: 'a'.repeat(1800) } });
  expect(screen.getByText('1800 / 2000')).toBeInTheDocument();
});

describe('with the extras on', () => {
  beforeEach(() => {
    mockFlags.extras = true;
  });

  it('sends the chosen daily target and submission type', async () => {
    jest.mocked(createAssignmentAction).mockResolvedValue({ assignmentId: 'a1' });
    renderNew();
    expect(screen.getByRole('heading', { level: 1, name: 'New assignment' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio').map((radio) => radio.textContent)).toEqual([
      'Self-report',
      'Audio recording',
      'Video',
      'Note',
    ]);
    pickEmma();
    fireEvent.change(screen.getByLabelText('What to do'), { target: { value: 'Scales' } });
    await userEvent.click(screen.getByLabelText('Daily target'));
    await userEvent.click(await screen.findByRole('option', { name: '15 min/day' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Video' }));
    submit();

    await waitFor(() => expect(createAssignmentAction).toHaveBeenCalled());
    expect(jest.mocked(createAssignmentAction).mock.calls[0][0]).toMatchObject({
      dailyTargetMinutes: 15,
      submissionType: 'video',
    });
  });

  it('previews the student, the due date in Polish and a step and chord summary', () => {
    renderPolish(edit('2026-12-13T00:00:00.000Z'));
    const preview = within(screen.getByRole('complementary'));
    expect(preview.getByText('Emma')).toBeInTheDocument();
    expect(preview.getByText('13 grudnia 2026')).toBeInTheDocument();
    expect(preview.getByText('1 krok · 2 akordy · nagranie audio')).toBeInTheDocument();
  });

  it('fills an edit with what is stored, and saves it to the same assignment', async () => {
    jest.mocked(updateAssignmentAction).mockResolvedValue({ assignmentId: 'a1' });
    renderWithIntl(
      <AssignmentCreate
        mode="edit"
        students={students}
        songs={songs}
        initial={{
          ...initial,
          dueDate: '2026-04-30T00:00:00.000Z',
          songId: 'g1',
          checklist: [],
          chordIds: [],
        }}
      />
    );

    expect(screen.getByRole('heading', { level: 1, name: 'Edit assignment' })).toBeInTheDocument();
    // The student is fixed on edit: no picker.
    expect(screen.queryByRole('group', { name: 'Student' })).not.toBeInTheDocument();
    // A filled extras section opens on edit.
    expect(screen.getByDisplayValue('Scales')).toBeVisible();
    expect(screen.getByLabelText('Due date')).toHaveValue('2026-04-30');
    expect(screen.getByLabelText('Daily target')).toHaveTextContent('20 min/day');
    expect(screen.getByRole('radio', { name: 'Audio recording' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/assignments/a1'));
    expect(updateAssignmentAction).toHaveBeenCalledWith(
      'a1',
      expect.objectContaining({
        studentId: 's1',
        title: 'Scales',
        songId: 'g1',
        dailyTargetMinutes: 20,
        submissionType: 'audio',
      })
    );
    expect(createAssignmentAction).not.toHaveBeenCalled();
  });
});

describe('with the AI helper on', () => {
  beforeEach(() => {
    mockFlags.ai = true;
  });

  it('drafts for the chosen student and song, once both are set', () => {
    renderNew();
    const generate = screen.getByRole('button', { name: 'Generate Assignment' });
    expect(generate).toBeDisabled();

    pickEmma();
    pickSong();
    expect(generate).toBeEnabled();
    fireEvent.click(generate);

    expect(mockStart).toHaveBeenCalledWith(
      expect.objectContaining({
        studentName: 'Emma Stone',
        studentId: 's1',
        focusArea: 'Wonderwall',
        recentSongs: ['Wonderwall'],
      })
    );
  });
});
