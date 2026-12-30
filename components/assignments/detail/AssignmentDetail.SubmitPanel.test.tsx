/**
 * The student's homework page shows the list with the open homework beside it.
 * Choosing another one only changes `?selected=`, and Next keeps the page
 * mounted then. Everything in the panel has to follow to the new homework.
 */
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { toggleChecklistItemAction } from '@/app/actions/assignment-checklist';
import { updateAssignmentStatusAction } from '@/app/actions/assignment-status';
import type { AssignmentDetail } from '@/lib/services/assignment-detail-queries';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';

import { AssignmentSubmitPanel } from './AssignmentDetail.SubmitPanel';

jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/assignment-checklist', () => ({ toggleChecklistItemAction: jest.fn() }));
jest.mock('@/app/actions/assignment-status', () => ({ updateAssignmentStatusAction: jest.fn() }));
jest.mock('@/lib/services/checklist-exercises', () => ({
  getChecklistExercises: () => Promise.resolve([]),
}));

const homework = (id: string, step: string): AssignmentDetail => ({
  id,
  title: id,
  description: null,
  status: 'in_progress',
  dueDate: null,
  teacherId: 't1',
  studentId: 's1',
  studentName: null,
  studentEmail: null,
  teacherName: null,
  song: null,
  lesson: null,
  checklist: [{ id: `${id}-step`, text: step, done: false }],
  chordDrill: null,
  chordDrillResult: null,
  dailyTargetMinutes: null,
  submissionType: 'self_report',
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-07-01T00:00:00Z',
});
const panel = (assignment: AssignmentDetail, pinHref?: string) => (
  <AssignmentSubmitPanel
    assignment={assignment}
    canManage={false}
    canAct
    effectiveStatus="in_progress"
    pinHref={pinHref}
  />
);
const scales = homework('scales', 'Play the scale slowly');
const chords = homework('chords', 'Change from C to G');

it('shows and ticks the steps of the homework that is open now', async () => {
  jest.mocked(toggleChecklistItemAction).mockResolvedValue({ success: true });
  const { rerender } = await renderServerTree(panel(scales));
  rerender(await resolveServerTree(panel(chords)));

  expect(screen.queryByText('Play the scale slowly')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('checkbox', { name: 'Change from C to G' }));
  await waitFor(() =>
    expect(toggleChecklistItemAction).toHaveBeenCalledWith('chords', 'chords-step', true)
  );
});

it('leaves an error behind with the homework it belongs to', async () => {
  jest.mocked(updateAssignmentStatusAction).mockResolvedValue({ error: 'failed' });
  const { rerender } = await renderServerTree(panel(scales));
  await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
  await userEvent.click(screen.getByRole('button', { name: 'Hand in' }));
  expect(await screen.findByRole('alert')).toBeInTheDocument();

  rerender(await resolveServerTree(panel(chords)));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('keeps a homework that is open by default in the address when asked to hand it in', async () => {
  await renderServerTree(panel(scales, '/dashboard/assignments?selected=scales'));
  await userEvent.click(screen.getByRole('button', { name: 'Mark complete' }));
  expect(window.location.search).toBe('?selected=scales');
});
