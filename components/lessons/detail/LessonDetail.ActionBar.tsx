import Link from 'next/link';
import { ArrowLeft, Pencil } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import type { LessonDetail, LessonHistoryEntry } from '@/lib/services/lesson-detail-queries';
import { LessonDeleteButton } from './LessonDetail.DeleteButton';
import { LessonHistoryButton } from './history/LessonDetail.HistoryButton';
import { lessonGhostButtonClass } from './lesson-detail.styles';

/** Claude Design action row above the lesson hero: back link left, actions right. */
export const LessonActionBar = async ({
  lesson,
  canEdit,
  history,
}: {
  lesson: LessonDetail;
  canEdit: boolean;
  history: LessonHistoryEntry[];
}) => {
  const t = await getTranslations('Lessons');
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <Link href="/dashboard/lessons" className={`${lessonGhostButtonClass} px-2.5 py-1.5`}>
        <ArrowLeft size={12} strokeWidth={1.6} aria-hidden="true" /> {t('title')}
      </Link>
      {canEdit && (
        <div className="flex flex-wrap items-center gap-2">
          {history.length > 0 && <LessonHistoryButton history={history} />}
          <Link href={`/dashboard/lessons/${lesson.id}/edit`} className={lessonGhostButtonClass}>
            <Pencil size={12} strokeWidth={1.6} aria-hidden="true" /> {t('editShort')}
          </Link>
          <LessonDeleteButton lessonId={lesson.id} />
        </div>
      )}
    </div>
  );
};
