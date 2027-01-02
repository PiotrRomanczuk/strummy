/**
 * AssignmentDetail, what the page says: heading, student, description, the song
 * and lesson rows, and the target and submission type that come with the extras.
 * What the viewer can do is in AssignmentDetail.actions.test.tsx.
 *
 * The component and its panels are async Server Components, so renders go
 * through renderServerTree.
 */
import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { AssignmentDetail as AssignmentDetailRow } from '@/lib/services/assignment-detail-queries';
import { buildAssignment } from '@/lib/testing/assignment-detail-fixtures';
import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { AssignmentDetail } from './AssignmentDetail';

const mockFlags = { extras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));
jest.mock('@/app/actions/assignment-status', () => ({ updateAssignmentStatusAction: jest.fn() }));
jest.mock('@/app/actions/assignment-checklist', () => ({ toggleChecklistItemAction: jest.fn() }));

jest.setTimeout(45000);

describe('AssignmentDetail', () => {
  it('renders the title, status, due date, and a back link to the list', async () => {
    await renderServerTree(
      <AssignmentDetail
        assignment={buildAssignment()}
        canManage={false}
        canAct={false}
        history={[]}
      />
    );

    expect(screen.getByText('Barre chord drill')).toBeInTheDocument();
    expect(screen.getByText('Not started')).toBeInTheDocument();
    expect(screen.getByText(/due December 31, 2099/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Assignments' })).toHaveAttribute(
      'href',
      '/dashboard/assignments'
    );
  });

  it('links to the owning student and shows the brief description', async () => {
    await renderServerTree(
      <AssignmentDetail
        assignment={buildAssignment()}
        canManage={false}
        canAct={false}
        history={[]}
      />
    );

    expect(screen.getByRole('link', { name: 'Emma Stone' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1'
    );
    expect(
      screen.getByText('Practice the F major shape up and down the neck.')
    ).toBeInTheDocument();
  });

  it('shows a fallback message when there is no description', async () => {
    await renderServerTree(
      <AssignmentDetail
        assignment={buildAssignment({ description: null })}
        canManage={false}
        canAct={false}
        history={[]}
      />
    );

    expect(screen.getByText('No description provided.')).toBeInTheDocument();
  });

  it('links to the linked song and lesson when present', async () => {
    await renderServerTree(
      <AssignmentDetail
        assignment={buildAssignment()}
        canManage={false}
        canAct={false}
        history={[]}
      />
    );

    expect(screen.getByRole('link', { name: /Wonderwall — Oasis/ })).toHaveAttribute(
      'href',
      '/dashboard/songs/song-1'
    );
    expect(screen.getByRole('link', { name: /July 20, 2026/ })).toHaveAttribute(
      'href',
      '/dashboard/lessons/lesson-1'
    );
  });

  it('omits the song and lesson links when not set', async () => {
    await renderServerTree(
      <AssignmentDetail
        assignment={buildAssignment({ song: null, lesson: null })}
        canManage={false}
        canAct={false}
        history={[]}
      />
    );

    expect(screen.queryByText('Song')).not.toBeInTheDocument();
    expect(screen.queryByText('Lesson')).not.toBeInTheDocument();
  });

  describe('without the extras', () => {
    const show = (overrides: Partial<AssignmentDetailRow>, canManage = true) =>
      renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment(overrides)}
          canManage={canManage}
          canAct
          history={[]}
        />
      );

    it.each([true, false])('hides target and submission type (canManage: %s)', async (manages) => {
      await show({ dailyTargetMinutes: 15, submissionType: 'audio' }, manages);
      expect(screen.getByRole('link', { name: /Wonderwall/ })).toBeInTheDocument();
      expect(screen.queryByText(/min\/day/)).not.toBeInTheDocument();
      expect(screen.queryByText('Goal')).not.toBeInTheDocument();
      expect(screen.queryByText('Submit as')).not.toBeInTheDocument();
    });

    it('leaves no empty list of details under the description', async () => {
      await show({ song: null, lesson: null });
      expect(document.querySelector('dl')).toBeNull();
    });
  });

  describe('daily target & submission type', () => {
    beforeEach(() => {
      mockFlags.extras = true;
    });
    afterEach(() => {
      mockFlags.extras = false;
    });

    it('surfaces the daily practice target and submission label', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ dailyTargetMinutes: 15, submissionType: 'audio' })}
          canManage={false}
          canAct={false}
          history={[]}
        />
      );

      expect(screen.getByText('Goal')).toBeInTheDocument();
      expect(screen.getByText('15 min/day')).toBeInTheDocument();
      expect(screen.getByText('Submit as')).toBeInTheDocument();
      expect(screen.getByText('Audio recording')).toBeInTheDocument();
    });

    it('omits the target line when there is no daily target, but always shows submit-as', async () => {
      await renderServerTree(
        <AssignmentDetail
          assignment={buildAssignment({ dailyTargetMinutes: null, submissionType: 'note' })}
          canManage={false}
          canAct={false}
          history={[]}
        />
      );

      expect(screen.queryByText('Goal')).not.toBeInTheDocument();
      expect(screen.getByText('Submit as')).toBeInTheDocument();
      expect(screen.getByText('Note')).toBeInTheDocument();
    });
  });
});
