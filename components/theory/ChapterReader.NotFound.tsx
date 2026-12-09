import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

interface ChapterNotFoundProps {
  /** Where "back" leads: the course when it is known, otherwise the course list. */
  href: string;
  /** True when `href` is the course (label "Back to the course"); false for the list. */
  isCourse: boolean;
}

/** "There is no such chapter" — design v2 4a, state "Not found". */
export function ChapterNotFound({ href, isCourse }: ChapterNotFoundProps) {
  const t = useTranslations('Theory');
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="font-serif text-2xl font-normal text-[var(--ink)]">
        {t('chapterNotFoundTitle')}
      </h1>
      <Button asChild variant="secondary" size="sm" className="mt-4">
        <Link href={href}>{isCourse ? t('chapterBackToCourse') : t('courseListTitle')}</Link>
      </Button>
    </div>
  );
}
