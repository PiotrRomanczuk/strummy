'use client';

import { RouteError } from '@/components/shared/RouteError';

export default function ProfileError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return <RouteError error={error} retry={retry} place="profile" />;
}
