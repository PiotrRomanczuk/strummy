import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import '@testing-library/jest-dom';
import ForgotPasswordForm from '@/components/auth/ForgotPasswordForm';

// Mock server actions
const mockResetPassword = jest.fn();

jest.mock('@/app/auth/actions', () => ({
  resetPassword: (...args: unknown[]) => mockResetPassword(...args),
}));

describe('ForgotPasswordForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('Rendering', () => {
    it('should render forgot password form with email field', () => {
      render(<ForgotPasswordForm />);

      expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /send reset link/i })).toBeInTheDocument();
    });

    it('should render instructions text', () => {
      render(<ForgotPasswordForm />);

      expect(screen.getByText(/enter your email.*reset link/i)).toBeInTheDocument();
    });
  });

  describe('Form Validation', () => {
    it('should show error for invalid email format', async () => {
      render(<ForgotPasswordForm />);

      const emailInput = screen.getByLabelText(/email/i);
      fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
      fireEvent.blur(emailInput);

      await waitFor(() => {
        expect(screen.getByText(/valid email required/i)).toBeInTheDocument();
      });
    });

    it('should show error when email is empty', async () => {
      render(<ForgotPasswordForm />);

      const emailInput = screen.getByLabelText(/email/i);
      fireEvent.change(emailInput, { target: { value: '' } });
      fireEvent.blur(emailInput);

      await waitFor(() => {
        expect(screen.getByText(/valid email required/i)).toBeInTheDocument();
      });
    });

    it('should not submit form with validation errors', async () => {
      render(<ForgotPasswordForm />);

      const submitButton = screen.getByRole('button', {
        name: /send reset link/i,
      });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(mockResetPassword).not.toHaveBeenCalled();
      });
    });
  });

  describe('Form Submission', () => {
    it('should call resetPassword with correct email', async () => {
      mockResetPassword.mockResolvedValue({ success: true });

      render(<ForgotPasswordForm />);

      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'test@example.com' },
      });

      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

      await waitFor(() => {
        expect(mockResetPassword).toHaveBeenCalledWith('test@example.com');
      });
    });

    it('should show success message on successful submission', async () => {
      mockResetPassword.mockResolvedValue({ success: true });

      render(<ForgotPasswordForm />);

      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'test@example.com' },
      });

      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'Check your inbox.' })).toBeInTheDocument();
      });
      expect(screen.getByRole('status')).toHaveTextContent('test@example.com');
    });

    it('lets the user resend the link or go back to change the email', async () => {
      jest.useFakeTimers();
      mockResetPassword.mockResolvedValue({ success: true });

      render(<ForgotPasswordForm />);
      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'test@example.com' },
      });
      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));
      await screen.findByRole('heading', { name: 'Check your inbox.' });

      // Locked for the first minute after the link went out.
      const resend = screen.getByRole('button', { name: /^resend \(1:00\)$/i });
      expect(resend).toBeDisabled();

      for (let second = 0; second < 60; second++) {
        act(() => {
          jest.advanceTimersByTime(1000);
        });
      }
      fireEvent.click(screen.getByRole('button', { name: /^resend link$/i }));
      expect(mockResetPassword).toHaveBeenCalledTimes(2);

      fireEvent.click(screen.getByRole('button', { name: /use a different email/i }));
      expect(screen.getByLabelText(/email/i)).toHaveValue('test@example.com');
      expect(screen.queryByRole('heading', { name: 'Check your inbox.' })).not.toBeInTheDocument();
    });

    // What `resetPassword` answers when it does not send the link.
    it.each([
      [
        'a rate limit',
        {
          error: 'Too many password reset attempts. Please try again in 5 minutes.',
          rateLimited: true,
          retryAfter: 300,
        },
        'Too many attempts. Please try again in 5 minutes.',
      ],
      [
        'a limiter that could not check',
        {
          error: 'Something went wrong. Try again in a moment.',
          rateLimited: false,
          retryAfter: 60,
        },
        'Something went wrong. Try again in a moment.',
      ],
      ['a failed send', { error: 'An unexpected error occurred' }, 'An unexpected error occurred'],
    ])('stays on the form and says why after %s', async (_what, answer, shown) => {
      mockResetPassword.mockResolvedValue(answer);

      render(<ForgotPasswordForm />);
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } });
      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(shown);
      expect(screen.queryByRole('heading', { name: 'Check your inbox.' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /send reset link/i })).toBeEnabled();
    });

    it('unlocks with a message when no answer comes back, and the next try sends the link', async () => {
      mockResetPassword
        .mockImplementationOnce(() => Promise.reject(new TypeError('Failed to fetch')))
        .mockResolvedValueOnce({ success: true });

      render(<ForgotPasswordForm />);
      fireEvent.change(screen.getByLabelText(/email/i), { target: { value: 'test@example.com' } });
      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

      expect(await screen.findByText('An unexpected error occurred')).toBeInTheDocument();
      const retry = screen.getByRole('button', { name: /send reset link/i });
      expect(retry).toBeEnabled();

      fireEvent.click(retry);
      expect(await screen.findByRole('heading', { name: 'Check your inbox.' })).toBeInTheDocument();
    });

    it('should disable submit button while submitting', async () => {
      mockResetPassword.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve({ success: true }), 100))
      );

      render(<ForgotPasswordForm />);

      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'test@example.com' },
      });

      const submitButton = screen.getByRole('button', {
        name: /send reset link/i,
      });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(submitButton).toBeDisabled();
      });
    });

    it('should show loading state while submitting', async () => {
      mockResetPassword.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve({ success: true }), 100))
      );

      render(<ForgotPasswordForm />);

      fireEvent.change(screen.getByLabelText(/email/i), {
        target: { value: 'test@example.com' },
      });

      fireEvent.click(screen.getByRole('button', { name: /send reset link/i }));

      await waitFor(() => {
        expect(screen.getByText(/sending/i)).toBeInTheDocument();
      });
    });
  });
});
