import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { TeacherDashboardSkeleton } from './TeacherDashboard.Skeleton';

describe('TeacherDashboardSkeleton', () => {
  it('is a busy status region in the dashboard layout, with no text to translate', () => {
    render(<TeacherDashboardSkeleton />);
    const region = screen.getByTestId('teacher-dashboard-skeleton');

    expect(region).toHaveAttribute('role', 'status');
    expect(region).toHaveAttribute('aria-busy', 'true');
    expect(region.querySelector('.ui-grid-hero')).not.toBeNull();
    expect(region).toHaveTextContent('');
  });
});
