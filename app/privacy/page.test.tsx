import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/pl.json';
import PrivacyPolicyPage, { metadata } from './page';

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => ({ user: null }),
}));
jest.mock('@/components/layout/LanguageToggle', () => ({ LanguageToggle: () => null }));
jest.mock('@/components/shared/fonts.constants', () => ({ themeFontClass: 'theme-strummy' }));
jest.mock('next/font/google', () => {
  const font = () => ({ variable: 'font-var' });
  return { Fraunces: font, Geist: font, Geist_Mono: font };
});

const renderPage = async () =>
  render(
    <NextIntlClientProvider locale="pl" messages={messages}>
      {await PrivacyPolicyPage()}
    </NextIntlClientProvider>
  );

describe('/privacy', () => {
  // Recorded from the page before the v2 layout: a legal text must not move.
  it('keeps every heading and sentence of the policy', async () => {
    const { container } = await renderPage();

    const text = [...container.querySelectorAll('section h2, section p, section li')]
      .map((node) => node.textContent)
      .join(' ');
    expect(text).toMatchSnapshot();
    expect(container.querySelectorAll('section')).toHaveLength(8);
  });

  it('anchors the table of contents to the eight sections', async () => {
    const { container } = await renderPage();

    const nav = screen.getAllByRole('navigation', { name: 'Na tej stronie' })[0];
    const anchors = [...nav.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href'));
    expect(anchors).toHaveLength(8);
    for (const anchor of anchors) expect(container.querySelector(anchor!)).not.toBeNull();
    expect(screen.getByText('Na tej stronie · 8 sekcji')).toBeInTheDocument();
  });

  it('is Polish only: the language switch is disabled with a reason', async () => {
    await renderPage();

    expect(screen.getByRole('button', { name: /tylko po polsku/ })).toBeDisabled();
    expect(metadata.title).toBe('Polityka prywatności — Strummy');
  });
});
