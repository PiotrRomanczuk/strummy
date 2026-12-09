import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

/** Drawing in progress: a light placeholder over the (light) score canvas, in dark mode too. */
export function TabViewerSkeleton() {
  return (
    <div
      data-testid="score-skeleton"
      className="absolute inset-0 space-y-3 rounded-lg bg-white p-4 dark:bg-neutral-100"
    >
      <Skeleton className="h-4 w-1/3 bg-neutral-200" />
      <Skeleton className="h-16 w-full bg-neutral-200" />
      <Skeleton className="h-16 w-full bg-neutral-200" />
    </div>
  );
}

type ErrorProps = { title: string; hint: string; downloadLabel: string; fileUrl: string };

/** The score could not be shown: a fixed message and the way out, the file itself. No exception text. */
export function TabViewerError({ title, hint, downloadLabel, fileUrl }: ErrorProps) {
  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="gap-3">
        <p>{hint}</p>
        <Button asChild variant="outline" size="sm" className="mt-2">
          <a href={fileUrl} download>
            {downloadLabel}
          </a>
        </Button>
      </AlertDescription>
    </Alert>
  );
}
