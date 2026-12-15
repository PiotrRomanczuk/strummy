import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import Page from './page';
import { renderPolish } from '@/lib/testing/intl-test-utils';

describe('admin drive-videos placeholder', () => {
  it('renders the Polish placeholder with a link back to system status', () => {
    renderPolish(<Page />);
    expect(screen.getByRole('heading', { level: 1, name: 'Wideo z Dysku' })).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: 'Strona w przebudowie' })
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Wróć do stanu systemu' })).toHaveAttribute(
      'href',
      '/dashboard/admin/debug'
    );
    expect(screen.queryByText(/coming soon/i)).not.toBeInTheDocument();
  });
});
