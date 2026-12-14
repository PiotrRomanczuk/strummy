import { Skeleton } from '@/components/ui/skeleton';

/** Student card skeleton (design v2 1e): identity block, four tiles, tab strip, two cards. */
export default function Loading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex flex-col gap-5 bg-[var(--ivory)] px-4 pb-16 pt-6 md:px-8 md:pt-7"
    >
      <Skeleton className="h-4 w-40" />
      <div className="flex items-start gap-4">
        <Skeleton className="size-14 shrink-0 rounded-full md:size-16" />
        <div className="flex-1 space-y-2.5">
          <Skeleton className="h-7 w-3/5 max-w-xs" />
          <Skeleton className="h-4 w-4/5 max-w-md" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-20 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-8 w-full max-w-md" />
      <div className="grid gap-5 md:grid-cols-[1.4fr_1fr]">
        <Skeleton className="h-64 rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
