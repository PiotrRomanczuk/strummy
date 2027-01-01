import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import en from '@/messages/en.json';

import FretboardPage from './page';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: 'theme-strummy' }));
jest.mock('@/app/actions/fretboard-presets', () => ({
  listFretboardPresets: () => new Promise(() => {}),
}));
jest.mock('@/app/actions/theory-scale-chapters', () => ({
  listTheoryChaptersForScale: () => new Promise(() => {}),
}));
jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(),
  redirect: (to: string) => {
    throw new Error(`redirect ${to}`);
  },
}));

const signIn = (user: { id: string } | null) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({ user } as never);

describe('/dashboard/fretboard', () => {
  it('sends a signed-out visitor to sign in and back here', async () => {
    signIn(null);
    await expect(FretboardPage()).rejects.toThrow(
      'redirect /sign-in?redirect=/dashboard/fretboard'
    );
  });

  it('shows the board with presets to a signed-in user', async () => {
    signIn({ id: 'u1' });
    render(
      <NextIntlClientProvider locale="en" messages={en}>
        {await FretboardPage()}
      </NextIntlClientProvider>
    );
    expect(screen.getAllByTestId(/^fb-cell-/)).toHaveLength(96);
    expect(screen.getByTestId('fb-save-preset')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('A Pentatonic Minor');
  });
});
