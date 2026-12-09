'use client';

import { usePathname } from 'next/navigation';
import { Toaster } from 'sonner';
import { useKeyboardViewport } from '@/hooks/useKeyboardViewport';
import { NavigationShell } from '@/components/navigation';

/** Public pages that draw their own header (`PublicHeader`), signed in or not. */
const PUBLIC_PAGES = ['/for-teachers', '/fretboard', '/beta', '/privacy'];

interface AppShellProps {
  children: React.ReactNode;
  user: { id?: string; email?: string } | null;
  /** `profiles.id` — what the notification bell filters on; not the auth id. */
  profileId?: string;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
  isDevelopment?: boolean;
}

export function AppShell({
  children,
  user,
  profileId,
  isAdmin,
  isTeacher,
  isStudent,
  isDevelopment = false,
}: AppShellProps) {
  const pathname = usePathname();
  useKeyboardViewport();

  // Hide chrome on auth pages even if stale user data is present (e.g. during logout).
  // Onboarding and the password/invite flows draw their own full-page layout
  // (Claude Design auth card / setup rail), so they get no app chrome either.
  const isAuthPage =
    ['/sign-in', '/sign-up', '/auth/login', '/auth/register'].includes(pathname || '') ||
    [
      '/onboarding',
      '/forgot-password',
      '/reset-password',
      '/accept-invitation',
      '/auth/auth-code-error',
      '/auth/verify-email-success',
    ].some((p) => (pathname || '').startsWith(p));
  // /dashboard/* owns its own shell (Sidebar + Topbar) via app/dashboard/layout.tsx.
  const isDashboardPage = (pathname || '').startsWith('/dashboard');

  const isPublicPage = PUBLIC_PAGES.includes(pathname || '');

  // Auth and public pages (or logged-out) — no app chrome. The landing page ships its own
  // marketing header and the auth pages their own AuthHeader, so rendering the
  // app Header here stacked a second, differently-styled bar on top of them —
  // and exposed the ConnectionStatus database badge to anonymous visitors.
  if (isAuthPage || isPublicPage || !user) {
    return (
      <>
        <main className="min-h-screen bg-background">{children}</main>
        <Toaster />
      </>
    );
  }

  // Dashboard owns its own chrome — pass children through.
  if (isDashboardPage) {
    return (
      <>
        {children}
        <Toaster />
      </>
    );
  }

  // Peripheral authenticated pages (/ai, /onboarding, /unsubscribe) — the app shell.
  return (
    <NavigationShell
      user={user}
      profileId={profileId}
      isAdmin={isAdmin}
      isTeacher={isTeacher}
      isStudent={isStudent}
      isDevelopment={isDevelopment}
    >
      {children}
    </NavigationShell>
  );
}
