import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from '@/components/ui/button';

const spinner = (btn: HTMLElement) => btn.querySelector('[data-slot="button-spinner"]');

describe('Button (design v2 1b)', () => {
  it('is enabled and idle by default, and calls onClick', () => {
    const onClick = jest.fn();
    render(<Button onClick={onClick}>Zapisz</Button>);
    const btn = screen.getByRole('button', { name: 'Zapisz' });
    expect(btn).not.toHaveAttribute('aria-busy');
    expect(spinner(btn)).toBeNull();

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('does not call onClick while disabled', () => {
    const onClick = jest.fn();
    render(
      <Button disabled onClick={onClick}>
        Zapisz
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Zapisz' });
    expect(btn).toBeDisabled();

    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('loading disables the button, sets aria-busy and shows a spinner', () => {
    const onClick = jest.fn();
    render(
      <Button loading onClick={onClick}>
        Zapisujemy…
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Zapisujemy…' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(spinner(btn)).toBeInTheDocument();

    fireEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('keeps asChild working: the child is the control, and loading is ignored', () => {
    const onClick = jest.fn((event: { preventDefault: () => void }) => event.preventDefault());
    render(
      <Button asChild loading onClick={onClick}>
        <a href="/x">Link</a>
      </Button>
    );
    const link = screen.getByRole('link', { name: 'Link' });
    expect(link).toHaveAttribute('href', '/x');
    expect(link).not.toHaveAttribute('aria-busy');
    expect(link).not.toHaveAttribute('disabled');
    expect(spinner(link)).toBeNull();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();

    fireEvent.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
