/**
 * The free fretboard as a visitor gets it from the server: the whole tool with
 * no account, in the language the link asks for, whatever else the link holds.
 */

import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import en from '@/messages/en.json';
import pl from '@/messages/pl.json';

import PublicFretboardPage, { generateMetadata } from './page';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: 'theme-strummy' }));
jest.mock('@/components/layout/LanguageToggle', () => ({
  LanguageToggle: () => <button>language</button>,
}));
// The page asks for its texts by locale, which the shared mock does not take.
jest.mock('next-intl/server', () => {
  const { createTranslator } = jest.requireActual('next-intl');
  const messages: Record<string, unknown> = {
    en: jest.requireActual('@/messages/en.json'),
    pl: jest.requireActual('@/messages/pl.json'),
  };
  return {
    getLocale: async () => 'en',
    getTranslations: async ({ locale, namespace }: { locale: string; namespace: string }) =>
      createTranslator({ locale, messages: messages[locale], namespace }),
  };
});

type Lang = string | string[] | undefined;
const search = (lang?: Lang) =>
  ({ searchParams: Promise.resolve({ lang }) }) as Parameters<typeof PublicFretboardPage>[0];

const signIn = (user: { id: string } | null) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({ user } as never);

async function openPage(lang?: Lang) {
  const { container } = render(
    <NextIntlClientProvider locale="en" messages={en}>
      {await PublicFretboardPage(search(lang))}
    </NextIntlClientProvider>
  );
  const json = container.querySelector('script[type="application/ld+json"]');
  return { structured: JSON.parse(json?.innerHTML ?? '{}') };
}

describe('/fretboard', () => {
  beforeEach(() => signIn(null));

  it('gives a visitor without an account the whole board', async () => {
    const { structured } = await openPage();

    expect(screen.getAllByTestId(/^fb-cell-/)).toHaveLength(96);
    expect(screen.getByTestId('fbp-heading')).toHaveTextContent(en.FretboardPublic.heading);
    expect(screen.getByTestId('fb-share-url')).toHaveTextContent(/^\/fretboard\?/);
    // Presets belong to an account.
    expect(screen.queryByTestId('fb-save-preset')).not.toBeInTheDocument();
    expect(structured).toMatchObject({ isAccessibleForFree: true, inLanguage: 'en' });
  });

  it('offers a signed-in visitor the studio instead of the demo', async () => {
    signIn({ id: 'u1' });
    await openPage();
    expect(screen.getByTestId('fbp-studio')).toHaveAttribute('href', '/dashboard');
    expect(screen.queryByTestId('fbp-demo')).not.toBeInTheDocument();
  });

  it('is Polish from the first render of a ?lang=pl link, the board included', async () => {
    const { structured } = await openPage('pl');

    expect(screen.getByTestId('fbp-heading')).toHaveTextContent(pl.FretboardPublic.heading);
    expect(screen.getByTestId('fb-title')).toHaveTextContent(
      pl.Fretboard.scales.pentatonic_minor.name
    );
    expect(structured.inLanguage).toBe('pl');
    // The link fixes the language, so the switch could not change anything.
    expect(screen.queryByRole('button', { name: 'language' })).not.toBeInTheDocument();
    const metadata = await generateMetadata(search('pl'));
    expect(metadata.title).toBe(pl.FretboardPublic.meta.title);
  });

  it.each([['klingon'], [''], [['pl', 'en']]])(
    'keeps the visitor’s own language for ?lang=%j',
    async (lang) => {
      await openPage(lang);
      expect(screen.getByTestId('fbp-heading')).toHaveTextContent(en.FretboardPublic.heading);
      expect(screen.getByRole('button', { name: 'language' })).toBeInTheDocument();
      expect((await generateMetadata(search(lang))).title).toBe(en.FretboardPublic.meta.title);
    }
  );

  it('gives search engines one address for both languages', async () => {
    for (const lang of [undefined, 'pl', 'en']) {
      const { alternates, robots, openGraph } = await generateMetadata(search(lang));
      expect(alternates?.canonical).toMatch(/\/fretboard$/);
      expect(openGraph?.url).toBe(alternates?.canonical);
      expect(robots).toEqual({ index: true, follow: true });
    }
  });
});
