import { Skeleton } from '@/components/ui/skeleton';

/** Skeleton of /dashboard/ai/history: header with tabs, filters, rows. */
export default function AIHistoryLoading() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-7" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="mt-4 h-8 w-64 max-w-full" />
      </div>
      <Skeleton className="h-10 w-full max-w-xl" />
      <div className="space-y-2 rounded-[14px] border border-[var(--rule)] p-3">
        {[0, 1, 2, 3].map((row) => (
          <Skeleton key={row} className="h-11 w-full" />
        ))}
      </div>
    </div>
  );
}
