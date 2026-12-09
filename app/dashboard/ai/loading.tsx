import { Skeleton } from '@/components/ui/skeleton';

/** Skeleton of /dashboard/ai: header with tabs, then two tool cards. */
export default function AILoading() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-7" aria-busy="true">
      <div className="space-y-2">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-80 max-w-full" />
        <Skeleton className="mt-4 h-8 w-64 max-w-full" />
      </div>
      <Skeleton className="h-64 w-full rounded-[14px]" />
      <Skeleton className="h-72 w-full rounded-[14px]" />
    </div>
  );
}
