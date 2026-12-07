import Link from 'next/link';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Server-side pagination for a browsable list — see
 * `docs/app-blueprint/reference/LIST_TABLE_PATTERN.md` §3.4.
 *
 * Design v2 1d (`.pgn`): status text on the left, previous / next as small
 * secondary buttons on the right, a rule above. No numbered page links.
 * The disabled ends stay in the DOM rather than unmounting, so the control does
 * not jump around as you page through.
 */

const linkClass = (enabled: boolean) =>
  cn(
    buttonVariants({ variant: 'outline', size: 'sm' }),
    'ui-tap text-[12.5px]',
    !enabled && 'pointer-events-none opacity-50'
  );

type Props = {
  page: number;
  totalPages: number;
  /** Build the href for a given page — the domain's own `buildHref`. */
  hrefForPage: (page: number) => string;
  labels: { prev: string; next: string; status: string };
};

export const ListPagination = ({ page, totalPages, hrefForPage, labels }: Props) => {
  // One page needs no controls; rendering an all-disabled pager is noise.
  if (totalPages <= 1) return null;

  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  return (
    <div
      data-slot="list-pagination"
      className="border-border text-muted-foreground mt-4 flex items-center justify-between gap-3 border-t px-4 py-3 text-[12.5px]"
    >
      <span>{labels.status}</span>
      <div className="flex items-center gap-1.5">
        <Link
          href={hrefForPage(page - 1)}
          aria-disabled={!hasPrev}
          tabIndex={hasPrev ? undefined : -1}
          className={linkClass(hasPrev)}
        >
          {labels.prev}
        </Link>
        <Link
          href={hrefForPage(page + 1)}
          aria-disabled={!hasNext}
          tabIndex={hasNext ? undefined : -1}
          className={linkClass(hasNext)}
        >
          {labels.next}
        </Link>
      </div>
    </div>
  );
};
