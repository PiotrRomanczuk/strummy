import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

const LessonStep = async () => {
  const t = await getTranslations('TeacherHome');
  return (
    <EmptyState
      variant="card"
      title={t('firstLessonTitle')}
      description={t('emptyScheduleHint')}
      action={{ label: `+ ${t('newLesson')}`, href: '/dashboard/lessons/new' }}
    />
  );
};

/** A teacher without a student or a lesson: the two first steps instead of the empty dashboard. */
export const NewStudioCards = async () => {
  const t = await getTranslations('TeacherHome');
  return (
    <div className="grid gap-5 md:grid-cols-2" data-testid="new-studio">
      <EmptyState
        variant="card"
        title={t('emptyStudioTitle')}
        description={t('emptyStudioHint')}
        action={{ label: `+ ${t('addStudent')}`, href: '/dashboard/users/new' }}
      />
      <LessonStep />
    </div>
  );
};

/** The step left once there is a student: in place of the day plan until the first lesson. */
export const FirstLessonCard = () => (
  <div className="min-w-0" data-testid="first-lesson">
    <LessonStep />
  </div>
);
