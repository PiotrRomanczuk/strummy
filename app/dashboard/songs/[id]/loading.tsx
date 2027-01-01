import { Skeleton } from '@/components/ui/skeleton';

/** Song page skeleton: header (cover + title), then the main column and the side column. */
export default function Loading() {
  return (
    <div aria-busy="true" className="px-4 pt-6 md:px-8">
      <div className="flex items-start gap-4 md:gap-6">
        <Skeleton className="size-[100px] shrink-0 rounded-xl md:size-40" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-9 w-2/3" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      </div>
      <div className="ui-grid-hero mt-6">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </div>
  );
}
