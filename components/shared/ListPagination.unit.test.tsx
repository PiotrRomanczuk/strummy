import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { ListPagination } from './ListPagination';

const labels = { prev: 'Poprzednie', next: 'Następne', status: '1–20 z 151' };
const hrefForPage = (p: number) => `/x?page=${p}`;

const link = (name: string) => screen.getByRole('link', { name });

describe('ListPagination', () => {
  it('renders nothing for a single page', () => {
    const { container } = render(
      <ListPagination page={1} totalPages={1} hrefForPage={hrefForPage} labels={labels} />
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('disables previous on the first page and shows the status', () => {
    render(<ListPagination page={1} totalPages={8} hrefForPage={hrefForPage} labels={labels} />);
    expect(screen.getByText('1–20 z 151')).toBeInTheDocument();
    expect(link('Poprzednie')).toHaveAttribute('aria-disabled', 'true');
    expect(link('Następne')).toHaveAttribute('aria-disabled', 'false');
    expect(link('Następne')).toHaveAttribute('href', '/x?page=2');
  });

  it('enables both on a middle page', () => {
    render(<ListPagination page={4} totalPages={8} hrefForPage={hrefForPage} labels={labels} />);
    expect(link('Poprzednie')).toHaveAttribute('aria-disabled', 'false');
    expect(link('Poprzednie')).toHaveAttribute('href', '/x?page=3');
    expect(link('Następne')).toHaveAttribute('aria-disabled', 'false');
  });

  it('disables next on the last page', () => {
    render(<ListPagination page={8} totalPages={8} hrefForPage={hrefForPage} labels={labels} />);
    expect(link('Następne')).toHaveAttribute('aria-disabled', 'true');
    expect(link('Poprzednie')).toHaveAttribute('aria-disabled', 'false');
  });
});
