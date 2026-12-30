/** The open homework on the student's page: what it says, and what it marks as late. */
import { screen } from '@testing-library/react';

import {
  getAssignmentDetail,
  getPracticeWeek,
  type AssignmentDetail,
} from '@/lib/services/assignment-detail-queries';
import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { StudentAssignmentPane } from './StudentAssignments.Pane';

const mockFlags = { extras: true };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
jest.mock('@/lib/services/assignment-detail-queries', () => ({
  getAssignmentDetail: jest.fn(),
  getPracticeWeek: jest.fn(),
}));
jest.mock('../detail/AssignmentDetail.SubmitPanel', () => ({
  AssignmentSubmitPanel: ({ canAct, effectiveStatus, pinHref }: Record<string, unknown>) => (
    <div
      data-testid="submit-panel"
      data-pin={String(pinHref)}
    >{`${effectiveStatus}, may act: ${canAct}`}</div>
  ),
}));

const homework: AssignmentDetail = {
  id: 'a1',
  title: 'Barre chords',
  description: null,
  status: 'in_progress',
  dueDate: '2020-08-01',
  teacherId: 't1',
  studentId: 's1',
  studentName: 'Emma Stone',
  studentEmail: null,
  teacherName: 'Anna Nowak',
  song: null,
  lesson: null,
  checklist: [],
  chordDrill: null,
  chordDrillResult: null,
  dailyTargetMinutes: 15,
  submissionType: 'self_report',
  createdAt: '2020-07-01T00:00:00Z',
  updatedAt: '2020-07-01T00:00:00Z',
};
const show = (extra: Partial<AssignmentDetail> = {}) => {
  jest.mocked(getAssignmentDetail).mockResolvedValue({ ...homework, ...extra });
  return renderServerTree(<StudentAssignmentPane assignmentId="a1" />);
};
/** The parts of the line under the title that are shown in red. */
const markedLate = () =>
  ['Assigned by Anna Nowak', 'due August 1, 2020', '15 min/day target'].filter((text) =>
    screen.queryByText(text)?.className.includes('--danger')
  );

beforeEach(() => {
  mockFlags.extras = true;
  jest.clearAllMocks();
  jest.mocked(getPracticeWeek).mockResolvedValue([]);
});

it('asks to pick one when the homework is gone or not theirs, and reads no practice', async () => {
  jest.mocked(getAssignmentDetail).mockResolvedValue(null);
  await renderServerTree(<StudentAssignmentPane assignmentId="a1" />);
  expect(screen.getByText('Pick an assignment on the left.')).toBeInTheDocument();
  expect(getPracticeWeek).not.toHaveBeenCalled();
});

it('says who gave it, by when and how much a day', async () => {
  await show();
  expect(screen.getByRole('heading', { name: 'Barre chords' })).toBeInTheDocument();
  expect(screen.getByText('Assigned by Anna Nowak')).toBeInTheDocument();
  expect(screen.getByText('due August 1, 2020')).toBeInTheDocument();
  expect(screen.getByText('15 min/day target')).toBeInTheDocument();
  expect(screen.getByText('No description provided.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /^Open full page/ })).toHaveAttribute(
    'href',
    '/dashboard/assignments/a1'
  );
});

it('says nothing about a daily target without the extras, in the practice log either', async () => {
  mockFlags.extras = false;
  await show();
  expect(screen.getByText('due August 1, 2020')).toBeInTheDocument();
  expect(screen.queryByText(/target/)).not.toBeInTheDocument();
});

it('is named after its song and counts the practice of that song', async () => {
  const song = { id: 'g1', title: 'Wonderwall', author: 'Oasis', chords: null };
  await show({ song, description: 'Czysto, 80 bpm' });
  expect(screen.getByRole('heading', { name: 'Wonderwall' })).toBeInTheDocument();
  expect(screen.getByText('Czysto, 80 bpm')).toBeInTheDocument();
  expect(getPracticeWeek).toHaveBeenCalledWith('s1', 'g1');
});

describe('late homework', () => {
  it.each([
    ['with', 'Anna Nowak'],
    ['without', null],
  ])('marks the due date and nothing else, %s a teacher name', async (_what, teacherName) => {
    await show({ teacherName });
    expect(markedLate()).toEqual(['due August 1, 2020']);
    expect(screen.getByTestId('submit-panel')).toHaveTextContent('overdue, may act: true');
  });

  it('is not late once it is done', async () => {
    await show({ status: 'completed' });
    expect(markedLate()).toEqual([]);
    expect(screen.getByTestId('submit-panel')).toHaveTextContent('completed, may act: true');
  });
});

it('hands the address that keeps it open on to the hand-in', async () => {
  jest.mocked(getAssignmentDetail).mockResolvedValue(homework);
  await renderServerTree(<StudentAssignmentPane assignmentId="a1" pinHref="/x?selected=a1" />);
  expect(screen.getByTestId('submit-panel')).toHaveAttribute('data-pin', '/x?selected=a1');
});
