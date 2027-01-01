import { Skeleton } from '@/components/ui/skeleton';

/** Loading state of the practice log: title, the form card and a few history rows. */
export function PracticeSkeleton() {
  return (
    <div className="ui-dash-page" aria-busy="true">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-2 h-8 w-64" />
      <Skeleton className="mt-2 h-4 w-48" />
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[400px_minmax(0,1fr)]">
        <Skeleton className="h-[420px] w-full rounded-[10px]" />
        <div className="grid gap-2">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
