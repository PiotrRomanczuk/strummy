import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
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
      <ListPageHeader title={t('chapterNotFoundTitle')} />
      <Button asChild variant="secondary" size="sm" className="mt-4">
        <Link href={href}>{isCourse ? t('chapterBackToCourse') : t('courseListTitle')}</Link>
      </Button>
    </div>
  );
}
