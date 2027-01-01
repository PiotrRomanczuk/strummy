import { Skeleton } from '@/components/ui/skeleton';

/** Loading state in the shape of the teacher dashboard (design v2 1c): greeting, plan, side cards. */
export const TeacherDashboardSkeleton = () => (
  <div
    className="ui-dash-page min-h-full"
    role="status"
    aria-busy="true"
    data-testid="teacher-dashboard-skeleton"
  >
    <Skeleton className="h-8 w-60" />
    <Skeleton className="mt-2 h-4 w-44" />
    <div className="ui-grid-hero mt-6">
      <Skeleton className="h-[300px] rounded-[14px] max-md:h-40" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-16 rounded-[14px]" />
        <Skeleton className="h-24 rounded-[14px]" />
      </div>
    </div>
    <div className="ui-grid-2 mt-5">
      <Skeleton className="h-52 rounded-[14px]" />
      <Skeleton className="h-52 rounded-[14px]" />
    </div>
  </div>
);
