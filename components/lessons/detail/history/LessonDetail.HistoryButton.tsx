'use client';

import { History } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { RevisionHistoryModal } from '@/components/history/RevisionHistoryModal';
import type { LessonHistoryEntry } from '@/lib/services/lesson-detail-queries';
import { lessonGhostButtonClass } from '../lesson-detail.styles';

/**
 * "Historia zmian" button of the lesson action bar. The trigger is built here,
 * on the client: a button rendered by the server component and handed to
 * `DialogTrigger asChild` arrives as a lazy element, which Radix Slot sometimes
 * cannot slot onto, and the whole lesson page fell into its error state
 * (OpenProject #3736).
 */
export function LessonHistoryButton({ history }: { history: LessonHistoryEntry[] }) {
  const t = useTranslations('Lessons');
  return (
    <RevisionHistoryModal
      history={history}
      triggerButton={
        <button type="button" className={lessonGhostButtonClass}>
          <History size={12} strokeWidth={1.6} aria-hidden="true" /> {t('historyButton')}
        </button>
      }
    />
  );
}
