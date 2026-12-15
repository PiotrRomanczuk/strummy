'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function SongsError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <RouteError error={error} retry={retry} place="songs" />;
}
