'use client';

import { useParams } from 'next/navigation';

import { RouteError } from '@/components/shared/RouteError';

/** The song card failed to load: retry, or back to the song (design v2 2b). */
export default function SongCardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const { id } = useParams<{ id: string }>();
  return (
    <RouteError
      error={error}
      retry={retry}
      place="songs"
      backHref={id ? `/dashboard/songs/${id}` : '/dashboard/songs'}
    />
  );
}
