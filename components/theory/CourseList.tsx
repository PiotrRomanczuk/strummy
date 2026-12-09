import Link from 'next/link';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/shared/EmptyState';
import { CourseListCard } from './CourseList.Card';
import type { TheoryCourse } from './theory.types';

interface CourseListProps {
  courses: TheoryCourse[];
  isStaff: boolean;
}

/**
 * Theory course list, design v2 (1a/1b): one responsive layout for every
 * screen width. Data comes from the server page; staff also get the drafts.
 */
export function CourseList({ courses, isStaff }: CourseListProps) {
  const t = useTranslations('Theory');
  const drafts = courses.filter((c) => !c.is_published).length;
  const counts = [t('courseListCountSubtitle', { count: courses.length })];
  if (isStaff && drafts > 0) counts.push(t('courseListDraftCount', { count: drafts }));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-8">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="font-mono text-[11px] uppercase tracking-[.16em] text-muted-foreground">
            {t('courseListEyebrow')}
          </div>
          <h1 className="mt-1 font-serif text-[28px] font-normal leading-none tracking-[-0.02em] sm:text-[34px]">
            {t('courseListTitle')}
          </h1>
          <p className="mt-1.5 text-[13px] text-muted-foreground">{counts.join(' · ')}</p>
        </div>
        {isStaff && (
          <Button size="sm" asChild>
            <Link href="/dashboard/theory/new">
              <Plus aria-hidden="true" />
              {t('courseListNewCourseButton')}
            </Link>
          </Button>
        )}
      </div>

      {courses.length === 0 ? (
        <EmptyState
          title={isStaff ? t('courseListEmptyStaff') : t('courseListEmptyStudent')}
          action={
            isStaff
              ? { label: t('courseListNewCourseButton'), href: '/dashboard/theory/new' }
              : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {courses.map((course) => (
            <CourseListCard key={course.id} course={course} isStaff={isStaff} />
          ))}
        </div>
      )}
    </div>
  );
}
