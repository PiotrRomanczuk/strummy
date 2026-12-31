import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { ChapterPosition } from './chapter-reader.helpers';

interface ChapterReaderHeaderProps {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  isDraft: boolean;
  position: ChapterPosition;
  canEdit: boolean;
}

/** Way back, draft label (staff), edit button (author), "Chapter N of M" with the position bar. */
export function ChapterReaderHeader({
  courseId,
  courseTitle,
  lessonId,
  isDraft,
  position,
  canEdit,
}: ChapterReaderHeaderProps) {
  const t = useTranslations('Theory');
  const label = { position: position.position, total: position.total };

  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <Link
          href={`/dashboard/theory/${courseId}`}
          className="min-w-0 truncate text-sm font-medium text-gold-ink hover:underline"
        >
          ← {courseTitle}
        </Link>
        {(isDraft || canEdit) && (
          <div className="flex shrink-0 items-center gap-2">
            {isDraft && (
              <span className="rounded-full border border-[var(--rule)] bg-[var(--rule-2)] px-2.5 py-0.5 text-xs font-medium text-[var(--ink-3)]">
                {t('courseDetailDraft')}
              </span>
            )}
            {canEdit && (
              <Button asChild variant="secondary" size="sm">
                <Link href={`/dashboard/theory/${courseId}/${lessonId}/edit`}>
                  {t('courseDetailEditButton')}
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <span className="font-mono text-xs text-[var(--ink-4)]">{t('chapterPosition', label)}</span>
        <Progress
          value={position.percent}
          aria-label={t('chapterProgressLabel', label)}
          className="h-1.5 w-40 bg-[var(--rule-2)]"
        />
      </div>
    </>
  );
}
