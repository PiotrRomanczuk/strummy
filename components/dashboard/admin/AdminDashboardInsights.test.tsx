/**
 * Mock the streaming server action as an async generator; assert the card,
 * the Polish-ready tiles and the generate button.
 */
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AdminDashboardInsights } from '@/components/dashboard/admin/AdminDashboardInsights';

const mockStream = jest.fn();
jest.mock('@/app/actions/ai', () => ({
  generateAdminInsightsStream: (...a: unknown[]) => mockStream(...a),
}));

const adminStats = {
  totalUsers: 25,
  totalTeachers: 1,
  totalStudents: 20,
  totalSongs: 100,
  totalLessons: 80,
  recentUsers: [],
};

beforeEach(() => {
  jest.clearAllMocks();
  // Real streaming server actions resolve to the async iterable across the
  // network boundary, so the mock returns a Promise (not a bare generator) to
  // guard against consuming the result without awaiting it.
  mockStream.mockImplementation(() =>
    Promise.resolve(
      (async function* () {
        yield 'Streamed insight';
      })()
    )
  );
});

describe('AdminDashboardInsights', () => {
  it('renders stats and the generate button', () => {
    renderWithIntl(<AdminDashboardInsights adminStats={adminStats} />);
    expect(screen.getByRole('button', { name: /generate analysis/i })).toBeInTheDocument();
    expect(screen.getByText('Students')).toBeInTheDocument();
    expect(screen.getByText('20')).toBeInTheDocument();
  });

  it('is entirely Polish under the pl locale', () => {
    renderPolish(<AdminDashboardInsights adminStats={adminStats} />);
    expect(screen.getByText('Analiza szkoły')).toBeInTheDocument();
    expect(screen.getByText('Uczniowie')).toBeInTheDocument();
    expect(screen.getByText('Nauczyciele')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wygeneruj analizę' })).toBeInTheDocument();
    expect(screen.queryByText(/Business Intelligence/)).not.toBeInTheDocument();
  });

  it('invokes the insights stream when generating', async () => {
    renderWithIntl(<AdminDashboardInsights adminStats={adminStats} />);
    fireEvent.click(screen.getByRole('button', { name: /generate analysis/i }));
    await waitFor(() => expect(mockStream).toHaveBeenCalled());
  });

  it('renders streamed chunks in the result frame with a history link', async () => {
    renderWithIntl(<AdminDashboardInsights adminStats={adminStats} />);
    fireEvent.click(screen.getByRole('button', { name: /generate analysis/i }));
    await waitFor(() => expect(screen.getByText('Streamed insight')).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /copy/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /see in history/i })).toHaveAttribute(
      'href',
      '/dashboard/ai/history'
    );
  });
});
