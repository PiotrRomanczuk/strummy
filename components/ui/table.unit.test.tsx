import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './table';

describe('Table (design v2 1d)', () => {
  it('renders a mono uppercase header and a selectable row', () => {
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Termin</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow data-state="selected">
            <TableCell>18:00</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    );
    expect(screen.getByRole('columnheader', { name: 'Termin' })).toHaveClass(
      'font-mono',
      'uppercase'
    );
    const cell = screen.getByRole('cell', { name: '18:00' });
    expect(cell.closest('tr')).toHaveAttribute('data-state', 'selected');
  });
});
