import { Skeleton } from '@/components/ui/skeleton';

/** Shown while the server counts the whole repertoire: header, view pills, one content block. */
export default function RepertoireStatsLoading() {
  return (
    <div className="px-4 py-6 md:px-8 md:py-7" role="status" aria-busy="true">
      <div className="mb-6 space-y-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-3/5 max-w-sm" />
        <div className="flex gap-2 overflow-hidden">
          <Skeleton className="h-8 w-24 shrink-0 rounded-full" />
          <Skeleton className="h-8 w-32 shrink-0 rounded-full" />
          <Skeleton className="h-8 w-28 shrink-0 rounded-full" />
          <Skeleton className="h-8 w-24 shrink-0 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-36 w-full" />
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Skeleton className="h-48" />
        <Skeleton className="h-48" />
      </div>
    </div>
  );
}
