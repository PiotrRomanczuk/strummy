import Link from 'next/link';
import { Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';

interface ChapterLockedProps {
  courseId: string;
  /** The chapter the student should be reading now; null when there is none. */
  resumeId: string | null;
}

/** A chapter the student has not opened yet: says why, and leads to the current one. */
export function ChapterLocked({ courseId, resumeId }: ChapterLockedProps) {
  const t = useTranslations('Theory');
  const course = `/dashboard/theory/${courseId}`;
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <Lock className="mx-auto mb-3 size-6 text-muted-foreground" aria-hidden="true" />
      <ListPageHeader title={t('chapterLockedTitle')} subtitle={t('chapterLockedHint')} />
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {resumeId && (
          <Button asChild size="sm">
            <Link href={`${course}/${resumeId}`}>{t('chapterLockedResume')}</Link>
          </Button>
        )}
        <Button asChild variant="secondary" size="sm">
          <Link href={course}>{t('chapterBackToCourse')}</Link>
        </Button>
      </div>
    </div>
  );
}
