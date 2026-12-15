import { useState } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import { PasswordInput } from '@/components/auth/PasswordInput';

function Harness({
  initial = '',
  showStrength = false,
}: {
  initial?: string;
  showStrength?: boolean;
}) {
  const [value, setValue] = useState(initial);
  return (
    <PasswordInput
      id="pw"
      label="Password"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      showStrength={showStrength}
      showForgotPassword
    />
  );
}

const typeInto = (value: string) =>
  fireEvent.change(screen.getByLabelText('Password'), { target: { value } });

describe('PasswordInput', () => {
  it('toggles visibility and names the action in the aria-label', () => {
    render(<Harness initial="secret" />);
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: /show password/i }));
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: /hide password/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
  });

  it('links to /forgot-password when asked', () => {
    render(<Harness />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/forgot-password');
  });

  it('shows no meter until the field has a value', () => {
    render(<Harness showStrength />);
    expect(screen.queryByTestId('password-strength')).not.toBeInTheDocument();
  });

  it.each([
    ['a', '1/3'],
    ['abcdefgh', '2/3'],
    ['abcdefg1', '3/3'],
  ])('counts required rules for %s as %s', (value, count) => {
    render(<Harness showStrength />);
    typeInto(value);
    expect(screen.getByTestId('password-required-count')).toHaveTextContent(count);
  });

  it('reaches the top level only for a long password meeting every rule', () => {
    render(<Harness showStrength />);
    typeInto('abcdefg1');
    const label = screen.getByTestId('password-strength-label').textContent;
    typeInto('abcdefghij1');
    expect(screen.getByTestId('password-strength-label').textContent).not.toBe(label);
  });

  it('marks the optional special character without counting it', () => {
    render(<Harness showStrength />);
    typeInto('abc!');
    const items = screen.getAllByRole('listitem');
    expect(items[items.length - 1]).toHaveAttribute('data-met', 'true');
    expect(screen.getByTestId('password-required-count')).toHaveTextContent('1/3');
  });

  it('shows the field error as an alert and flags the input', () => {
    render(
      <PasswordInput id="pw" label="Password" value="" onChange={() => undefined} error="Nope" />
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Nope');
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-invalid', 'true');
  });
});
