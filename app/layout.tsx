import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale } from 'next-intl/server';

import { AppShell } from '@/components/layout/AppShell';
import { AuthHashErrorBanner } from '@/components/auth/AuthHashErrorBanner';
import { Providers } from '@/components/providers/QueryProvider';
import { PostHogProvider } from '@/components/providers/PostHogProvider';
import { PostHogPageView } from '@/components/providers/PostHogPageView';
import { PostHogIdentify } from '@/components/providers/PostHogIdentify';

import './globals.css';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createLogger } from '@/lib/logger';
import { getFontVariableClasses, getAllFontClasses } from '@/lib/fonts';
import { FontProvider } from '@/lib/fonts/FontProvider';
import { DYNAMIC_FONT_SWITCHING } from '@/lib/fonts/fonts.config';

const log = createLogger('Layout');

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Strummy - Guitar Teaching Studio',
  description:
    'The premium platform for guitar teachers to manage students, lessons, and track progress',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon-light.svg', type: 'image/svg+xml', media: '(prefers-color-scheme: light)' },
      { url: '/favicon-dark.svg', type: 'image/svg+xml', media: '(prefers-color-scheme: dark)' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Strummy',
  },
  // Safari turns long digit runs (ids, dates, amounts) into tel: links that
  // the user did not ask for. Real phone numbers use explicit tel: links.
  formatDetection: { telephone: false },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover' as const,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  log.debug('RootLayout rendering');
  const locale = await getLocale();
  const { user, profileId, isAdmin, isTeacher, isStudent, isDevelopment } =
    await getUserWithRolesSSR();
  log.debug('User roles', {
    userId: user?.id,
    isAdmin,
    isTeacher,
    isStudent,
    isDevelopment,
  });

  // When dynamic switching is enabled, load all fonts
  // Otherwise, load only the active font scheme
  const fontClasses = DYNAMIC_FONT_SWITCHING ? getAllFontClasses() : getFontVariableClasses();

  const content = (
    <NextIntlClientProvider>
      {/* Inside the provider: the banner's sentences are translated. */}
      <AuthHashErrorBanner />
      <PostHogProvider>
        <Suspense fallback={null}>
          <PostHogPageView />
        </Suspense>
        <PostHogIdentify
          userId={user?.id ?? null}
          email={user?.email ?? null}
          isAdmin={isAdmin}
          isTeacher={isTeacher}
          isStudent={isStudent}
        />
        <Providers>
          <AppShell
            user={user}
            profileId={profileId}
            isAdmin={isAdmin}
            isTeacher={isTeacher}
            isStudent={isStudent}
            isDevelopment={isDevelopment}
          >
            {children}
          </AppShell>
        </Providers>
      </PostHogProvider>
    </NextIntlClientProvider>
  );

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
        />
      </head>
      <body className={`${fontClasses} font-sans antialiased`}>
        {DYNAMIC_FONT_SWITCHING ? <FontProvider>{content}</FontProvider> : content}
      </body>
    </html>
  );
}
