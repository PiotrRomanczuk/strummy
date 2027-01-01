import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { createTranslator, NextIntlClientProvider } from 'next-intl';

import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';
import BetaNoticePage, { generateMetadata } from './page';

// `getTranslations` normally resolves the request locale from cookies; here the
// locale is picked per test so both languages can be rendered.
let mockLocale: 'en' | 'pl' = 'en';
jest.mock('next-intl/server', () => ({
  getTranslations: async (namespace: string) =>
    createTranslator({
      locale: mockLocale,
      messages: mockLocale === 'pl' ? plMessages : enMessages,
      namespace: namespace as 'BetaNotice',
    }),
}));

jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => ({ user: null }),
}));
jest.mock('@/components/layout/LanguageToggle', () => ({ LanguageToggle: () => null }));
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: 'theme-strummy' }));

const renderPage = async () =>
  render(
    <NextIntlClientProvider
      locale={mockLocale}
      messages={mockLocale === 'pl' ? plMessages : enMessages}
    >
      {await BetaNoticePage()}
    </NextIntlClientProvider>
  );

describe('/beta', () => {
  it('renders the English notice', async () => {
    mockLocale = 'en';
    await renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Beta notice');
    expect(screen.getByRole('heading', { name: 'What is stored' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'p.romanczuk@gmail.com' })).toHaveAttribute(
      'href',
      'mailto:p.romanczuk@gmail.com'
    );
  });

  it('renders the Polish notice, with the contact address filled in', async () => {
    mockLocale = 'pl';
    await renderPage();

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Informacja o becie');
    expect(screen.getByRole('heading', { name: 'Co jest przechowywane' })).toBeInTheDocument();
    expect(screen.getByText(/Napisz na p\.romanczuk@gmail\.com/)).toBeInTheDocument();
    expect(screen.queryByText('What is stored')).not.toBeInTheDocument();
  });

  it.each(['en', 'pl'] as const)('keeps every sentence of the %s notice', async (locale) => {
    mockLocale = locale;
    const { container } = await renderPage();
    const notice = (locale === 'pl' ? plMessages : enMessages).BetaNotice;
    // The browser tab and the old back link are not part of the document.
    const outside = ['metaTitle', 'metaDescription', 'back'];
    const copy = Object.entries(notice).filter(([key]) => !outside.includes(key));
    const sentences = copy.flatMap(([, value]) =>
      typeof value === 'string' ? [value] : Object.values(value)
    );
    for (const sentence of sentences) {
      const text = sentence.replace(/<\/?mail>/g, '').replace('{contact}', 'p.romanczuk@gmail.com');
      expect(container).toHaveTextContent(text);
    }
  });

  it('anchors the table of contents to the five sections', async () => {
    mockLocale = 'en';
    const { container } = await renderPage();

    const nav = screen.getAllByRole('navigation', { name: 'On this page' })[0];
    const anchors = [...nav.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href'));
    expect(anchors).toEqual(['#meaning', '#stored', '#where', '#minors', '#delete']);
    for (const anchor of anchors) expect(container.querySelector(anchor!)).not.toBeNull();
    expect(screen.getByText('On this page · 5 sections')).toBeInTheDocument();

    fireEvent.click(nav.querySelector('a[href="#where"]')!);
    expect(nav.querySelector('a[href="#where"]')).toHaveAttribute('aria-current', 'location');
  });

  it('translates the page title', async () => {
    mockLocale = 'pl';
    expect((await generateMetadata()).title).toBe('Informacja o becie — Strummy');
  });

  it('has the same sections and paragraphs in both languages', () => {
    const shape = (messages: typeof enMessages) =>
      Object.entries(messages.BetaNotice).map(([key, value]) =>
        typeof value === 'string' ? key : [key, Object.keys(value)]
      );
    expect(shape(plMessages)).toEqual(shape(enMessages));
  });
});
