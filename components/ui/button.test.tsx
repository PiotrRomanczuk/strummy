import { render, screen } from '@testing-library/react';
import { Button } from '@/components/ui/button';

describe('Button (design v2 1b)', () => {
  it.each([
    ['default', 'bg-foreground'],
    ['secondary', 'border-border'],
    ['outline', 'border-border'],
    ['ghost', 'text-muted-foreground'],
    ['destructive', 'bg-destructive'],
    ['destructive-outline', 'border-destructive'],
    ['link', 'text-gold-ink'],
  ] as const)('renders variant %s', (variant, cls) => {
    render(<Button variant={variant}>Zapisz</Button>);
    const btn = screen.getByRole('button', { name: 'Zapisz' });
    expect(btn).toHaveClass(cls);
    expect(btn).toHaveAttribute('data-variant', variant);
  });

  it('uses the gold primary in dark mode', () => {
    render(<Button>Zapisz</Button>);
    expect(screen.getByRole('button')).toHaveClass('dark:bg-primary');
  });

  it.each([
    ['sm', 'h-8'],
    ['default', 'h-10'],
    ['lg', 'h-12'],
    ['icon-sm', 'size-8'],
    ['icon', 'size-10'],
    ['icon-lg', 'size-12'],
  ] as const)('renders size %s', (size, cls) => {
    render(<Button size={size}>x</Button>);
    expect(screen.getByRole('button')).toHaveClass(cls);
  });

  it('loading disables the button, sets aria-busy and shows a spinner', () => {
    render(<Button loading>Zapisujemy…</Button>);
    const btn = screen.getByRole('button');
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn.querySelector('[data-slot="button-spinner"]')).toBeInTheDocument();
  });

  it('is idle by default', () => {
    render(<Button>Zapisz</Button>);
    const btn = screen.getByRole('button');
    expect(btn).toBeEnabled();
    expect(btn).not.toHaveAttribute('aria-busy');
    expect(btn.querySelector('[data-slot="button-spinner"]')).toBeNull();
  });

  it('keeps asChild working', () => {
    render(
      <Button asChild loading>
        <a href="/x">Link</a>
      </Button>
    );
    expect(screen.getByRole('link', { name: 'Link' })).toHaveAttribute('href', '/x');
  });
});
