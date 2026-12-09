import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { AuthWait } from '@/components/auth/AuthWait';

describe('AuthLayout', () => {
  it('links the logo to the landing page and defaults the back link there too', () => {
    renderWithIntl(<AuthLayout>content</AuthLayout>);
    expect(screen.getByTestId('auth-logo')).toHaveAttribute('href', '/');
    expect(screen.getByTestId('auth-back-link')).toHaveAttribute('href', '/');
    expect(screen.getByText('content')).toBeInTheDocument();
  });

  it('takes the back link target and label from props', () => {
    renderWithIntl(
      <AuthLayout backHref="/sign-in" backLabel="Back to sign in">
        content
      </AuthLayout>
    );
    const link = screen.getByTestId('auth-back-link');
    expect(link).toHaveAttribute('href', '/sign-in');
    expect(link).toHaveTextContent('Back to sign in');
  });
});

describe('AuthWait', () => {
  it('announces the sentence and the optional hint as a status', () => {
    render(<AuthWait title="Loading…" hint="One moment" />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.getByText('One moment')).toBeInTheDocument();
  });
});
