import { Skeleton } from '@/components/ui/skeleton';

/** Shown while the path is read: the title, the card with the next step, two stages. */
export default function RecordingPathLoading() {
  return (
    <div className="px-4 py-6 md:px-8 md:py-7" role="status" aria-busy="true">
      <div className="max-w-4xl space-y-6">
        <div className="space-y-2">
          <Skeleton className="h-9 w-3/5 max-w-sm" />
          <Skeleton className="h-4 w-4/5 max-w-md" />
        </div>
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <Skeleton className="h-36 w-full rounded-xl" />
      </div>
    </div>
  );
}
