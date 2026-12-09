'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';

interface HeaderProps {
  backHref: string;
  courseTitle: string;
  isEdit: boolean;
}

/** "← Course title" link and the page heading. */
export function TheoryLessonHeader({ backHref, courseTitle, isEdit }: HeaderProps) {
  const t = useTranslations('Theory');

  return (
    <>
      <Link
        href={backHref}
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        {courseTitle}
      </Link>
      <h1 className="mt-1 font-serif text-2xl">
        {isEdit ? t('lessonFormEditTitle') : t('lessonFormNewTitle')}
      </h1>
    </>
  );
}
