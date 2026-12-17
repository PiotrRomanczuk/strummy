import { Fraunces, Geist, Geist_Mono } from 'next/font/google';

/**
 * The only place the three Claude Design faces are loaded. next/font hosts
 * every loader call as its own instance, so a page never calls Geist(),
 * Geist_Mono() or Fraunces() itself: it uses `dashboardFontVariables`, or
 * `themeFontClass` from `components/shared/fonts.constants`. ESLint refuses
 * `next/font/*` imports in app/ and components/ (`project/one-font-definition`).
 * The dashboard shell applies these once, so every page under it renders the
 * sidebar, top bar and content in the design fonts.
 */
export const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  weight: ['300', '400', '500', '600', '700'],
  display: 'swap',
});

export const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500'],
  display: 'swap',
});

export const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-fraunces',
  axes: ['opsz'],
  // Real italic: 65 files set `font-serif … italic`; without it the browser fakes a slant.
  style: ['normal', 'italic'],
  display: 'swap',
});

export const dashboardFontVariables = `${geist.variable} ${geistMono.variable} ${fraunces.variable}`;
