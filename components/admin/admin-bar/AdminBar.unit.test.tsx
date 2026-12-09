import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';

import { AdminBar } from './AdminBar';

let mockPath = '/dashboard/admin/prompts';
jest.mock('next/navigation', () => ({
  usePathname: () => mockPath,
  useRouter: () => ({ push: jest.fn() }),
}));

function renderBar(path: string) {
  mockPath = path;
  return render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <AdminBar />
    </NextIntlClientProvider>
  );
}

describe('AdminBar', () => {
  it('marks the active page with aria-current', () => {
    renderBar('/dashboard/admin/prompts');
    expect(screen.getByRole('link', { name: 'Prompty AI' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('link', { name: 'Stan systemu' })).not.toHaveAttribute('aria-current');
  });

  it('links to all six pages incl. logs', () => {
    renderBar('/dashboard/logs');
    expect(screen.getAllByRole('link')).toHaveLength(6);
    expect(screen.getByRole('link', { name: 'Dzienniki' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('combobox')).toHaveValue('/dashboard/logs');
  });

  it('is hidden on pages with their own navigation', () => {
    renderBar('/dashboard/admin/lab/songs/1');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });
});
