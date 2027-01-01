import { Skeleton } from '@/components/ui/skeleton';

/** Detail-shaped skeleton: back link, status chip, title, two cards. */
export default function Loading() {
  return (
    <div
      className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 py-6 md:px-8"
      aria-busy="true"
      data-testid="assignment-detail-skeleton"
    >
      <Skeleton className="h-4 w-24" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-[22px] w-24 rounded-full" />
        <Skeleton className="h-10 w-3/5" />
        <Skeleton className="h-4 w-2/5" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-[220px] rounded-xl" />
        <Skeleton className="h-[220px] rounded-xl" />
      </div>
    </div>
  );
}
