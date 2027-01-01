'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function TasksError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  // RouteError has no "tasks" place yet (primitive, not changed here): the generic one fits.
  return <RouteError error={error} retry={retry} place="page" />;
}
