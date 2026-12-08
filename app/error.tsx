'use client';

import '@/app/design-tokens.css';

import { RouteError } from '@/components/shared/RouteError';

/**
 * Root error boundary: any route outside `/dashboard` that has no own
 * error.tsx. It sits inside the root layout, so next-intl is available; the
 * `.theme-strummy` wrapper supplies the tokens the dashboard shell would.
 */
export default function RootError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="theme-strummy flex min-h-screen items-center justify-center bg-[var(--ivory)]">
      <RouteError error={error} retry={retry} place="page" />
    </div>
  );
}
