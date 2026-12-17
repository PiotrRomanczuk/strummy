import { fireEvent, screen } from '@testing-library/react';
// Shared pieces now translate their aria-labels (#3756).
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import '@testing-library/jest-dom';

import FormAlert from './FormAlert';

describe('FormAlert', () => {
  it('defaults to the error tone with role alert', () => {
    render(<FormAlert message="Nie zapisano" />);
    const bar = screen.getByRole('alert');
    expect(bar).toHaveAttribute('data-tone', 'error');
    expect(bar).toHaveTextContent('Nie zapisano');
  });

  it.each(['warning', 'info', 'success'] as const)('renders %s as a polite status', (type) => {
    render(<FormAlert type={type} message="Komunikat" />);
    const bar = screen.getByRole('status');
    expect(bar).toHaveAttribute('data-tone', type);
    expect(bar).toHaveAttribute('aria-live', 'polite');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a title and lets the visitor dismiss it', () => {
    const onDismiss = jest.fn();
    render(
      <FormAlert type="info" title="Tytuł" message="Treść" dismissable onDismiss={onDismiss} />
    );
    expect(screen.getByText('Tytuł')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss alert' }));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
