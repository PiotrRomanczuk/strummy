import { Skeleton } from '@/components/ui/skeleton';

/** Loading state of the explorer (design 1d): rail, title, board, three cards. */
export const FretboardSkeleton = ({ label }: { label: string }) => (
  <div
    data-testid="fb-skeleton"
    role="status"
    aria-busy="true"
    aria-label={label}
    className="min-h-full bg-[var(--ivory)] px-6 pt-7 pb-16"
  >
    <div className="mx-auto grid max-w-[1440px] gap-5 min-[861px]:grid-cols-[240px_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-9 w-full rounded-full" />
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
      <div className="flex min-w-0 flex-col gap-[18px]">
        <Skeleton className="h-12 w-2/3" />
        <Skeleton className="h-[248px] w-full rounded-[14px]" />
        <div className="grid gap-4 min-[861px]:grid-cols-3">
          <Skeleton className="h-56 w-full rounded-[14px]" />
          <Skeleton className="h-56 w-full rounded-[14px]" />
          <Skeleton className="h-56 w-full rounded-[14px]" />
        </div>
      </div>
    </div>
  </div>
);
