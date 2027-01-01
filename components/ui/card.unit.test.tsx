import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from './card';

describe('Card (design v2 1d)', () => {
  it('renders header with title, description and action slot', () => {
    render(
      <Card>
        <CardHeader>
          <CardTitle>Dziś</CardTitle>
          <CardDescription>Opis</CardDescription>
          <CardAction>Kalendarz</CardAction>
        </CardHeader>
        <CardContent>Treść</CardContent>
      </Card>
    );
    expect(screen.getByText('Dziś')).toHaveAttribute('data-slot', 'card-title');
    expect(screen.getByText('Opis')).toHaveAttribute('data-slot', 'card-description');
    expect(screen.getByText('Kalendarz')).toHaveAttribute('data-slot', 'card-action');
    expect(screen.getByText('Treść')).toBeInTheDocument();
  });

  it('uses the token border, no shadow, and keeps caller classes', () => {
    render(<Card className="extra">x</Card>);
    const card = screen.getByText('x');
    expect(card).toHaveClass('border-border', 'rounded-xl', 'extra');
    expect(card).not.toHaveClass('shadow-sm');
  });
});
