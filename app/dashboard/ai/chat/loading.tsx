import { Skeleton } from '@/components/ui/skeleton';

/** Skeleton of /dashboard/ai/chat: tabs, then the conversation list beside the transcript. */
export default function AIChatLoading() {
  return (
    <div className="flex h-[calc(100svh-56px)] flex-col gap-3 p-3 md:p-6" aria-busy="true">
      <Skeleton className="h-8 w-64 max-w-full" />
      <div className="flex min-h-0 grow overflow-hidden rounded-[14px] border border-[var(--rule)]">
        <div className="hidden w-[260px] space-y-2 border-r border-[var(--rule)] p-3 md:block">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-9 w-4/5" />
          <Skeleton className="h-9 w-3/5" />
        </div>
        <div className="grow space-y-3 p-4">
          <Skeleton className="h-16 w-full" />
        </div>
      </div>
    </div>
  );
}
