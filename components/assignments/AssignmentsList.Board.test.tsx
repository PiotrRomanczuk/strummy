/**
 * Teacher board (design v2 1a/1d): templates link, pager over `?page=`, filter
 * state kept in the links, and the three empty states.
 */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { AssignmentListCounts } from '@/lib/services/assignment-list-params';
import { AssignmentsList } from './AssignmentsList';

const mockFlags = { extras: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_ASSIGNMENT_EXTRAS() {
    return mockFlags.extras;
  },
}));
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
}));

const counts: AssignmentListCounts = {
  all: 62,
  not_started: 62,
  in_progress: 0,
  completed: 0,
  overdue: 0,
  cancelled: 0,
};

const students = [{ id: 's1', name: 'Emma Stone', email: null }];

describe('AssignmentsList teacher board', () => {
  afterEach(() => {
    mockFlags.extras = false;
  });

  it('has no templates link without the extras', async () => {
    await renderServerTree(
      <AssignmentsList rows={[]} counts={counts} asStudent={false} canCreate />
    );
    expect(screen.queryByRole('link', { name: 'Templates' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /New assignment/ }).length).toBeGreaterThan(0);
  });

  it('links to the templates page next to "New assignment"', async () => {
    mockFlags.extras = true;
    await renderServerTree(
      <AssignmentsList rows={[]} counts={counts} asStudent={false} canCreate />
    );
    expect(screen.getByRole('link', { name: 'Templates' })).toHaveAttribute(
      'href',
      '/dashboard/assignments/templates'
    );
  });

  it('pages through the rows: status, previous disabled on page 1, next to page 2', async () => {
    await renderServerTree(
      <AssignmentsList
        rows={[]}
        counts={counts}
        asStudent={false}
        q="barre"
        studentId="s1"
        page={1}
        total={62}
        totalPages={2}
      />
    );
    expect(screen.getByText('1–50 of 62')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Previous' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    // The filters ride along; the page is the only thing that changes.
    expect(screen.getByRole('link', { name: 'Next →' })).toHaveAttribute(
      'href',
      '/dashboard/assignments?q=barre&student=s1&page=2'
    );
  });

  it('shows no pager for a single page', async () => {
    await renderServerTree(<AssignmentsList rows={[]} counts={counts} asStudent={false} />);
    expect(screen.queryByText(/ of /)).not.toBeInTheDocument();
  });

  it('keeps search and student when switching tab, and renders the filter controls', async () => {
    await renderServerTree(
      <AssignmentsList
        rows={[]}
        counts={counts}
        asStudent={false}
        canCreate
        students={students}
        q="barre"
        tab="open"
      />
    );
    expect(screen.getByRole('tab', { name: /Completed/ })).toHaveAttribute(
      'href',
      '/dashboard/assignments?tab=completed&q=barre'
    );
    expect(screen.getByRole('searchbox', { name: 'Search assignments by title' })).toHaveValue(
      'barre'
    );
    expect(screen.getByRole('combobox', { name: 'Filter by student' })).toBeInTheDocument();
  });

  it('offers "Clear filters" when a filter leaves nothing', async () => {
    await renderServerTree(<AssignmentsList rows={[]} counts={counts} asStudent={false} q="zzz" />);
    expect(screen.getByText('No assignments match these filters.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear filters' })).toBeInTheDocument();
  });

  it('offers a "New assignment" call to action on an empty open tab', async () => {
    await renderServerTree(
      <AssignmentsList rows={[]} counts={counts} asStudent={false} canCreate />
    );
    expect(screen.getByText(/^No assignments yet/)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'New assignment' })).toHaveLength(2);
  });
});
