import { Fraunces, Geist, Geist_Mono } from 'next/font/google';

/**
 * The only place fonts are loaded: the three Claude Design faces. next/font hosts
 * every loader call as its own instance, so a page never calls Geist(),
 * Geist_Mono() or Fraunces() itself: it uses `dashboardFontVariables`, or
 * `themeFontClass` from `components/shared/fonts.constants`. ESLint refuses
 * `next/font/*` imports in app/ and components/ (`project/one-font-definition`).
 * The root layout puts them on <body>, where dialogs, menus and toasts render;
 * page wrappers repeat them next to `.theme-strummy`.
 *
 * Geist and Geist Mono have no `weight` list on purpose: one variable file covers
 * 100–900, and with a list the browser fakes the weights left out (mono uses 600).
 */
export const geist = Geist({
  subsets: ['latin'],
  variable: '--font-geist',
  display: 'swap',
});

export const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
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
