import { render, screen } from '@testing-library/react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label, FieldMessage } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Switch } from '@/components/ui/switch';

describe('Form fields (design v2 1c)', () => {
  it('default label stays sentence-case beside a checkbox and a switch', () => {
    render(
      <>
        <Checkbox id="c1" />
        <Label htmlFor="c1">Zgoda</Label>
        <Switch id="s1" />
        <Label htmlFor="s1">Powiadomienia</Label>
      </>
    );
    for (const name of ['Zgoda', 'Powiadomienia']) {
      const label = screen.getByText(name);
      expect(label).toHaveAttribute('data-variant', 'plain');
      expect(label).toHaveClass('text-sm');
      expect(label).not.toHaveClass('font-mono', 'uppercase');
    }
  });

  it('input is 16 px on a phone and 14 px from md', () => {
    render(<Input aria-label="i" />);
    expect(screen.getByLabelText('i')).toHaveClass('text-base', 'md:text-sm');
  });

  it('textarea is 16 px on a phone and 14 px from md', () => {
    render(<Textarea aria-label="t" />);
    expect(screen.getByLabelText('t')).toHaveClass('text-base', 'md:text-sm');
  });

  it('renders a 44 px input with a mono label above it when variant="field"', () => {
    render(
      <>
        <Label htmlFor="t" variant="field">
          Tytuł
        </Label>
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
