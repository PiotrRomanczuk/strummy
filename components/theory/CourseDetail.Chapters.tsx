import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ToneBadge } from '@/components/shared/ToneBadge';
import type { TheoryChapterRow } from './theory.types';

interface CourseDetailChaptersProps {
  courseId: string;
  chapters: TheoryChapterRow[];
  isStaff: boolean;
}

/** Numbered chapter list of a course (design v2 2a/2b); drafts are marked in words. */
export function CourseDetailChapters({ courseId, chapters, isStaff }: CourseDetailChaptersProps) {
  const t = useTranslations('Theory');

  if (chapters.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center">
        <p className="text-sm text-muted-foreground">{t('courseDetailNoChapters')}</p>
        {isStaff && (
          <Button size="sm" variant="outline" asChild>
            <Link href={`/dashboard/theory/${courseId}/new`}>
              {t('courseDetailAddFirstChapter')}
            </Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <ol
      aria-label={t('courseDetailChaptersLabel')}
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
    >
      {chapters.map((chapter, i) => (
        <li key={chapter.id}>
          <Link
            href={`/dashboard/theory/${courseId}/${chapter.id}`}
            className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent max-md:min-h-14"
          >
            <span className="w-6 shrink-0 text-right font-mono text-sm text-muted-foreground">
              {i + 1}.
            </span>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-1 font-medium">{chapter.title}</p>
              {chapter.excerpt && (
                <p className="line-clamp-1 text-xs text-muted-foreground">{chapter.excerpt}</p>
              )}
            </div>
            {isStaff && !chapter.is_published && <ToneBadge>{t('courseDetailDraft')}</ToneBadge>}
            <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ol>
  );
}
