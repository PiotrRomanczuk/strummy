/**
 * AssignmentDetail, what the viewer can do with an assignment: the teacher's
 * menu, status changes, the checklist and the chord drill, by role.
 */
import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { buildAssignment, buildHistory } from '@/lib/testing/assignment-detail-fixtures';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { resolveServerTree } from '@/lib/testing/resolve-async-server-components';

import { AssignmentDetail } from './AssignmentDetail';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));

const mockUpdateAssignmentStatusAction = jest.fn();
jest.mock('@/app/actions/assignment-status', () => ({
  updateAssignmentStatusAction: (...args: unknown[]) => mockUpdateAssignmentStatusAction(...args),
}));

const mockToggleChecklistItemAction = jest.fn();
jest.mock('@/app/actions/assignment-checklist', () => ({
  toggleChecklistItemAction: (...args: unknown[]) => mockToggleChecklistItemAction(...args),
}));

jest.setTimeout(45000);

describe('AssignmentDetail actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('teacher/admin management (canManage)', () => {
    it('shows the Edit link when canManage is true', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment()}
          canManage={true}
          canAct={false}
          history={[]}
        />
      );

      expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute(
        'href',
        '/dashboard/assignments/assignment-1/edit'
      );
    });

    it('hides the Edit link when canManage is false', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment()}
          canManage={false}
          canAct={false}
          history={[]}
        />
      );

      expect(screen.queryByRole('link', { name: 'Edit' })).not.toBeInTheDocument();
    });

    it('shows a history trigger only when canManage is true and history exists, and it opens the revision modal', async () => {
      const { rerender } = await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment()}
          canManage={true}
          canAct={false}
          history={buildHistory()}
        />
      );

      await userEvent.click(screen.getByRole('button', { name: 'More' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'View history' }));

      expect(await screen.findByText('Created')).toBeInTheDocument();
      expect(screen.getByText('Status changed to in progress')).toBeInTheDocument();

      // AssignmentDetail (and its children) are async Server Components, so the
      // tree must be re-resolved before RTL's synchronous rerender.
      rerender(
        await resolveServerTree(
          <AssignmentDetail
            assignment={buildAssignment()}
            canManage={false}
            canAct={false}
            history={buildHistory()}
          />
        )
      );
      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
    });
  });

  describe('status actions gated by canAct/canManage', () => {
    it('shows a read-only status line and no action buttons when canAct is false', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ status: 'not_started' })}
          canManage={true}
          canAct={false}
          history={[]}
        />
      );

      expect(screen.getByText('Status: Not started')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Start working' })).not.toBeInTheDocument();
    });

    it('limits a student (canManage=false) to the student-safe transitions', async () => {
      // Taking a completion back is where the two roles differ.
      const show = (canManage: boolean) =>
        renderServerTree(
          <AssignmentDetail
            assignment={buildAssignment({ status: 'completed' })}
            canManage={canManage}
            canAct
            history={[]}
          />
        );
      const reopen = () => screen.queryByRole('button', { name: 'Mark as not done' });

      const { unmount } = await show(false);
      expect(reopen()).not.toBeInTheDocument();
      unmount();

      await show(true);
      expect(reopen()).toBeInTheDocument();
    });

    it('offers a student starting the work as the only button on a new assignment', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ status: 'not_started' })}
          canManage={false}
          canAct
          history={[]}
        />
      );

      // A leaked cancel button has no label of its own, so the whole list is compared.
      expect(screen.getAllByRole('button')).toEqual([
        screen.getByRole('button', { name: 'Start working' }),
      ]);
    });

    it('gives a teacher/admin (canManage=true) the full transition set including cancel', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ status: 'not_started' })}
          canManage={true}
          canAct={true}
          history={[]}
        />
      );

      expect(screen.getByRole('button', { name: 'Start working' })).toBeInTheDocument();
      // Cancelling lives in the "More" menu, behind a confirmation.
      expect(screen.queryByRole('button', { name: 'Cancel assignment' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'More' }));
      expect(
        await screen.findByRole('menuitem', { name: 'Cancel assignment' })
      ).toBeInTheDocument();
    });

    it('cancels through the confirmation dialog with the existing status action', async () => {
      mockUpdateAssignmentStatusAction.mockResolvedValue({ success: true, newStatus: 'cancelled' });
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ id: 'assignment-7' })}
          canManage={true}
          canAct={true}
          history={[]}
        />
      );

      await userEvent.click(screen.getByRole('button', { name: 'More' }));
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Cancel assignment' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Yes, cancel' }));

      await waitFor(() =>
        expect(mockUpdateAssignmentStatusAction).toHaveBeenCalledWith('assignment-7', 'cancelled')
      );
    });

    it('offers no More menu to a student', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment()}
          canManage={false}
          canAct={true}
          history={buildHistory()}
        />
      );

      expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument();
    });

    it('calls updateAssignmentStatusAction with the assignment id and target status on click', async () => {
      mockUpdateAssignmentStatusAction.mockResolvedValue({
        success: true,
        newStatus: 'in_progress',
      });

      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ id: 'assignment-42', status: 'not_started' })}
          canManage={false}
          canAct={true}
          history={[]}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: 'Start working' }));

      await waitFor(() =>
        expect(mockUpdateAssignmentStatusAction).toHaveBeenCalledWith(
          'assignment-42',
          'in_progress',
          'not_started'
        )
      );
      await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
    });
  });

  describe('checklist', () => {
    it('renders checklist items and lets an acting student toggle them', async () => {
      mockToggleChecklistItemAction.mockResolvedValue({ success: true });

      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({
            checklist: [
              { id: 'c1', text: 'Warm up', done: false },
              { id: 'c2', text: 'Play the shape', done: true },
            ],
          })}
          canManage={false}
          canAct={true}
          history={[]}
        />
      );

      expect(screen.getByText('Warm up')).toBeInTheDocument();
      const checkbox = screen.getByRole('checkbox', { name: 'Warm up' });
      expect(checkbox).not.toBeDisabled();

      fireEvent.click(checkbox);

      await waitFor(() =>
        expect(mockToggleChecklistItemAction).toHaveBeenCalledWith('assignment-1', 'c1', true)
      );
    });

    it('disables checklist toggles when canAct is false', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({
            checklist: [{ id: 'c1', text: 'Warm up', done: false }],
          })}
          canManage={true}
          canAct={false}
          history={[]}
        />
      );

      expect(screen.getByRole('checkbox', { name: 'Warm up' })).toBeDisabled();
    });
  });

  // The drill's own states are in ChordDrillView.unit.test.tsx. Here: what the
  // detail hands it, and that a manager is never offered the student's drill.
  describe('chord drill', () => {
    it('offers it to the owning student only, with this assignment and its result', async () => {
      const assignment = buildAssignment({
        status: 'in_progress',
        chordDrill: { chord_ids: ['C', 'G'] },
        chordDrillResult: { score: 1, total: 2, completed_at: '2026-07-15T12:00:00Z' },
      });
      const show = (canManage: boolean) =>
        renderServerTree(
          <AssignmentDetail assignment={assignment} canManage={canManage} canAct history={[]} />
        );
      const start = () => screen.queryByRole('link', { name: /chord drill/i });

      const { unmount } = await show(false);
      expect(screen.getByText('Chord drill · 2 chords')).toBeInTheDocument();
      expect(screen.getByText('Score 1/2 · July 15, 2026')).toBeInTheDocument();
      expect(start()).toHaveAttribute('href', '/dashboard/skills/chord-quiz?drill=assignment-1');
      unmount();

      await show(true);
      expect(screen.getByText('Score 1/2 · July 15, 2026')).toBeInTheDocument();
      expect(start()).not.toBeInTheDocument();
    });

    it('offers its student no start once the assignment is cancelled', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ status: 'cancelled', chordDrill: { chord_ids: ['C'] } })}
          canManage={false}
          canAct
          history={[]}
        />
      );

      expect(screen.getByText('Chord drill · 1 chord')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /chord drill/i })).not.toBeInTheDocument();
    });
  });

  describe('submit panel framing', () => {
    it('frames the status action as a hand-in for an acting student', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ status: 'not_started' })}
          canManage={false}
          canAct={true}
          history={[]}
        />
      );

      expect(screen.getByText('Your practice')).toBeInTheDocument();
      expect(screen.getByText('Hand it in')).toBeInTheDocument();
      expect(screen.getByText(/mark it complete to send it to your teacher/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Start working' })).toBeInTheDocument();
    });

    it('uses neutral status framing (no hand-in copy) for a managing teacher', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ status: 'not_started' })}
          canManage={true}
          canAct={true}
          history={[]}
        />
      );

      expect(screen.getByText('Update status')).toBeInTheDocument();
      expect(screen.getByText('Progress')).toBeInTheDocument();
      expect(
        screen.queryByText(/mark it complete to send it to your teacher/i)
      ).not.toBeInTheDocument();
    });
  });
});
