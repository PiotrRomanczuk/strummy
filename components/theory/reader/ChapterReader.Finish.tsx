'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ToneBadge } from '@/components/shared/ToneBadge';
import {
  completeTheoryChapter,
  uncompleteTheoryChapter,
} from '@/app/dashboard/theory/progress-actions';
import type { ChapterNav } from '../theory.types';

interface ChapterReaderFinishProps {
  courseId: string;
  lessonId: string;
  isDone: boolean;
  /** The chapter that follows in the course, open or not. */
  next: ChapterNav | null;
  isNextOpen: boolean;
}

/**
 * End of a chapter for a student: "finish and go on", or — once finished — the
 * way on and an undo. Finishing is what opens the next chapter.
 */
export function ChapterReaderFinish({
  courseId,
  lessonId,
  isDone,
  next,
  isNextOpen,
}: ChapterReaderFinishProps) {
  const t = useTranslations('Theory');
  const { isPending, hasError, complete, undo } = useChapterFinish(courseId, lessonId);
  const href = (id: string) => `/dashboard/theory/${courseId}/${id}`;

  return (
    <section
      aria-label={t('chapterFinishLabel')}
      className="mt-10 space-y-3 rounded-xl border border-border bg-card p-4 md:p-5"
    >
      {isDone ? (
        <ToneBadge tone="success" icon={<Check className="size-3.5" aria-hidden="true" />}>
          {t('chapterDone')}
        </ToneBadge>
      ) : (
        <p className="text-sm text-muted-foreground">{t('chapterFinishHint')}</p>
      )}

      {next && <p className="font-medium">{t('chapterNextUp', { title: next.title })}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {!isDone && (
          <Button loading={isPending} onClick={complete} className="max-md:min-h-12">
            {next ? t('chapterCompleteAndNext') : t('chapterComplete')}
          </Button>
        )}
        {isDone && next && isNextOpen && (
          <Button asChild className="max-md:min-h-12">
            <Link href={href(next.id)}>{t('chapterGoOn')} →</Link>
          </Button>
        )}
        {isDone && (
          <Button variant="ghost" size="sm" loading={isPending} onClick={undo}>
            {t('chapterUndo')}
          </Button>
        )}
      </div>

      {!isDone && next && !isNextOpen && (
        <p className="text-xs text-muted-foreground">{t('chapterNextLockedHint')}</p>
      )}
      <div role="status" aria-live="polite">
        {hasError && <p className="text-[13px] text-destructive">{t('chapterFinishError')}</p>}
      </div>
    </section>
  );
}

/** Finish and undo as server actions; both end in a visible state or an error line. */
function useChapterFinish(courseId: string, lessonId: string) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [hasError, setHasError] = useState(false);

  function complete() {
    startTransition(async () => {
      const result = await completeTheoryChapter(courseId, lessonId);
      setHasError('error' in result);
      if ('error' in result) return;
      if (result.nextLessonId) router.push(`/dashboard/theory/${courseId}/${result.nextLessonId}`);
      else router.refresh();
    });
  }

  function undo() {
    startTransition(async () => {
      const result = await uncompleteTheoryChapter(courseId, lessonId);
      setHasError('error' in result);
      if (!('error' in result)) router.refresh();
    });
  }

  return { isPending, hasError, complete, undo };
}
