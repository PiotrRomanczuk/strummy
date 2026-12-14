import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import type { ChapterNav } from '../theory.types';

interface ChapterReaderNavProps {
  courseId: string;
  prev: ChapterNav | null;
  next: ChapterNav | null;
  isLast: boolean;
}

const EYEBROW = 'font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--ink-4)]';
const TITLE_LINK = 'text-sm font-medium text-gold-ink hover:underline';

/**
 * Previous / next chapter. Phone: a bar stuck to the bottom of the screen with
 * two buttons. From `md` up: eyebrow + chapter title on each side of a rule.
 * The last chapter shows a notice with a way back to the course.
 */
export function ChapterReaderNav({ courseId, prev, next, isLast }: ChapterReaderNavProps) {
  const t = useTranslations('Theory');
  const href = (c: ChapterNav) => `/dashboard/theory/${courseId}/${c.id}`;

  return (
    <nav aria-label={t('chapterNavLabel')}>
      {isLast && (
        <div
          role="status"
          className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm"
        >
          <span>{t('chapterLastNotice')}</span>
          <Button asChild variant="secondary" size="sm">
            <Link href={`/dashboard/theory/${courseId}`}>{t('chapterBackToCourse')}</Link>
          </Button>
        </div>
      )}

      <div className="mt-10 hidden items-start justify-between gap-6 border-t border-[var(--rule)] pt-6 md:flex">
        <div className="min-w-0">
          {prev && (
            <>
              <div className={EYEBROW}>← {t('chapterPrev')}</div>
              <Link href={href(prev)} className={TITLE_LINK}>
                {prev.title}
              </Link>
            </>
          )}
        </div>
        <div className="min-w-0 text-right">
          {next && (
            <>
              <div className={EYEBROW}>{t('chapterNext')} →</div>
              <Link href={href(next)} className={TITLE_LINK}>
                {next.title}
              </Link>
            </>
          )}
        </div>
      </div>

      <ChapterMobileBar courseId={courseId} prev={prev} next={next} />
    </nav>
  );
}

function ChapterMobileBar({
  courseId,
  prev,
  next,
}: Pick<ChapterReaderNavProps, 'courseId' | 'prev' | 'next'>) {
  const t = useTranslations('Theory');
  const href = (c: ChapterNav) => `/dashboard/theory/${courseId}/${c.id}`;

  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] -mx-4 mt-8 flex gap-2 border-t border-[var(--rule)] bg-[var(--paper)] px-4 pb-3.5 pt-3 md:hidden">
      {prev ? (
        <Button asChild variant="secondary" className="min-h-12 flex-1">
          <Link href={href(prev)} aria-label={`${t('chapterPrev')}: ${prev.title}`}>
            ← {t('chapterPrev')}
          </Link>
        </Button>
      ) : (
        <span className="flex-1" />
      )}
      {next && (
        <Button asChild className="min-h-12 flex-1">
          <Link href={href(next)} aria-label={`${t('chapterNext')}: ${next.title}`}>
            {t('chapterNext')} →
          </Link>
        </Button>
      )}
    </div>
  );
}
