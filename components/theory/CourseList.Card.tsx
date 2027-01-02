import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { cn } from '@/lib/utils';
import { TheoryLevelBadge } from './TheoryLevelBadge';
import type { TheoryCourse } from './theory.types';

/** One course. A draft (only staff ever receive one) gets a dashed border and the word "Szkic". */
export function CourseListCard({ course, isStaff }: { course: TheoryCourse; isStaff: boolean }) {
  const t = useTranslations('Theory');
  const isDraft = isStaff && !course.is_published;

  return (
    <Link
      href={`/dashboard/theory/${course.id}`}
      data-draft={isDraft || undefined}
      className={cn(
        'group flex flex-col gap-2 rounded-xl border border-border bg-card p-4 transition-colors sm:p-5',
        'hover:border-primary/40 focus-visible:ring-ring/40 focus-visible:ring-[3px] outline-none',
        isDraft && 'border-dashed'
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <TheoryLevelBadge level={course.level} />
        {isStaff && course.is_starter && !isDraft && (
          <ToneBadge tone="gold">{t('courseStarter')}</ToneBadge>
        )}
        {isDraft && <ToneBadge>{t('courseDetailDraft')}</ToneBadge>}
      </div>
      <h3 className="font-serif text-xl leading-tight line-clamp-2">{course.title}</h3>
      {course.description && (
        <p className="text-sm text-muted-foreground line-clamp-2">{course.description}</p>
      )}
      <div className="mt-auto flex items-center justify-between gap-2 pt-1 font-mono text-xs text-muted-foreground">
        <span>
          {t('courseCardChapterCount', { count: course.lesson_count })}
          {course.student_count !== undefined &&
            ` · ${t('courseCardStudentCount', { count: course.student_count })}`}
        </span>
        {isDraft && <span>{t('courseCardDraftHidden')}</span>}
      </div>
    </Link>
  );
}
