import { render, screen } from '@testing-library/react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label, FieldMessage } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';

describe('Form fields (design v2 1c)', () => {
  it('renders a 44 px input with a mono label above it', () => {
    render(
      <>
        <Label htmlFor="t">Tytuł</Label>
        <Input id="t" />
      </>
    );
    expect(screen.getByLabelText('Tytuł')).toHaveClass('h-11');
    expect(screen.getByText('Tytuł')).toHaveClass('font-mono', 'uppercase');
  });

  it('plain label keeps the sentence-case look', () => {
    render(<Label variant="plain">Zgoda</Label>);
    expect(screen.getByText('Zgoda')).not.toHaveClass('uppercase');
  });

  it('links an error message to the invalid field', () => {
    render(
      <>
        <Input aria-label="Tytuł" aria-invalid="true" aria-describedby="t-err" />
        <FieldMessage id="t-err" tone="error">
          Tytuł musi mieć co najmniej 3 znaki.
        </FieldMessage>
      </>
    );
    const input = screen.getByLabelText('Tytuł');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Tytuł musi mieć co najmniej 3 znaki.');
    expect(screen.getByText(/co najmniej 3/)).toHaveClass('text-destructive');
  });

  it('shows a hint under a textarea', () => {
    render(
      <>
        <Textarea aria-label="Notatka" aria-describedby="n-hint" />
        <FieldMessage id="n-hint">Widzi ją też uczeń.</FieldMessage>
      </>
    );
    expect(screen.getByLabelText('Notatka')).toHaveAccessibleDescription('Widzi ją też uczeń.');
    expect(screen.getByText('Widzi ją też uczeń.')).toHaveClass('text-muted-foreground');
  });

  it('renders checkbox and switch', () => {
    render(
      <>
        <Checkbox aria-label="c" defaultChecked />
        <Switch aria-label="s" defaultChecked />
      </>
    );
    expect(screen.getByRole('checkbox', { name: 'c' })).toHaveAttribute('data-state', 'checked');
    expect(screen.getByRole('switch', { name: 's' })).toHaveAttribute('data-state', 'checked');
  });
});
