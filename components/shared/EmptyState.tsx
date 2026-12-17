import Link from 'next/link';
import Image from 'next/image';
import { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Card, CardContent } from '@/components/ui/card';

interface EmptyStateProps {
  icon?: LucideIcon;
  illustration?: string;
  title: string;
  description?: string;
  action?: {
    label: string;
    href?: string;
    onClick?: () => void;
  };
  /** `filtered` = a search/filter returned nothing; pair it with `onClearFilters`. */
  variant?: 'default' | 'card' | 'table-cell' | 'filtered';
  onClearFilters?: () => void;
}

const PRIMARY_BTN =
  'inline-flex items-center justify-center rounded-[10px] bg-[var(--ink)] px-4 py-2 text-[13px] font-medium text-[var(--paper)] no-underline focus-visible:outline-2 focus-visible:outline-[var(--gold)]';
const SECONDARY_BTN =
  'inline-flex items-center justify-center rounded-[10px] border border-[var(--rule)] bg-transparent px-3.5 py-1.5 text-[13px] font-medium text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]';

/**
 * Empty state, design v2 option 1f: a mark, a serif title, one sentence and at
 * most one action. The `filtered` variant is the compact "no results" form with
 * a secondary "Clear filters" button.
 *
 * @example
 * ```tsx
 * <EmptyState
 *   title="No lessons yet"
 *   description="Schedule the first one."
 *   action={{ label: "New lesson", href: "/dashboard/lessons/new" }}
 * />
 * <EmptyState variant="filtered" title="No results" onClearFilters={reset} />
 * ```
 */
export default function EmptyState({
  icon: Icon,
  illustration,
  title,
  description,
  action,
  variant = 'default',
  onClearFilters,
}: EmptyStateProps) {
  const t = useTranslations('EmptyState');
  const isFiltered = variant === 'filtered';

  const mark = illustration ? (
    <Image src={illustration} alt="" width={48} height={48} aria-hidden="true" />
  ) : (
    !isFiltered && (
      <div className="mb-1 grid size-[52px] place-items-center rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] font-[family-name:var(--serif)] text-[22px] text-[var(--gold-2)]">
        {Icon ? <Icon className="size-6" aria-hidden="true" /> : <span aria-hidden="true">♪</span>}
      </div>
    )
  );

  const TitleTag = isFiltered ? 'h3' : 'h2';
  const titleClass = isFiltered
    ? 'm-0 text-sm font-semibold leading-snug text-[var(--ink)]'
    : 'm-0 font-[family-name:var(--serif)] text-xl font-normal tracking-[-0.01em] text-[var(--ink)]';

  const content = (
    <div className="flex flex-col items-center gap-2.5 text-center">
      {mark}
      <TitleTag className={titleClass}>{title}</TitleTag>
      {description && (
        <p className="m-0 max-w-[380px] text-[13.5px] leading-relaxed text-[var(--ink-3)]">
          {description}
        </p>
      )}
      {isFiltered && onClearFilters && (
        <button type="button" onClick={onClearFilters} className={`${SECONDARY_BTN} mt-1`}>
          {t('clearFilters')}
        </button>
      )}
      {!isFiltered && action && (
        <div className="mt-2">
          {action.href ? (
            <Link href={action.href} className={PRIMARY_BTN}>
              {action.label}
            </Link>
          ) : (
            <button type="button" onClick={action.onClick} className={PRIMARY_BTN}>
              {action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );

  if (variant === 'card') {
    return (
      <Card>
        <CardContent className="py-11">{content}</CardContent>
      </Card>
    );
  }

  const paddingClass = variant === 'default' ? 'py-11' : 'py-7';
  return <div className={`${paddingClass} px-6`}>{content}</div>;
}
