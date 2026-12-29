'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { History, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { RevisionHistoryModal } from '@/components/history/RevisionHistoryModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { LessonHistoryEntry } from '@/lib/services/lesson-detail-queries';

import { LessonDeleteButton } from './LessonDetail.DeleteButton';

const itemClass = 'min-h-11 cursor-pointer gap-2.5 text-sm';

/**
 * The "⋯" menu of the phone header (staff): Edit, History (when there is one,
 * as on the desktop), Delete. History and
 * Delete are the existing dialogs; their own triggers stay hidden and the menu
 * items click them, so the dialogs are not written a second time.
 */
export const LessonMobileMenu = ({
  lessonId,
  history,
}: {
  lessonId: string;
  history: LessonHistoryEntry[];
}) => {
  const t = useTranslations('Lessons');
  const historyTrigger = useRef<HTMLButtonElement>(null);
  const deleteHolder = useRef<HTMLSpanElement>(null);

  return (
    <>
      {/* modal={false}: a dialog opened from a modal menu leaves the page unclickable. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={t('mobileMenu')}
            className="ui-tap cursor-pointer rounded-lg border border-[var(--rule)] bg-[var(--card)] text-[var(--ink-2)]"
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-44">
          <DropdownMenuItem asChild className={itemClass}>
            <Link href={`/dashboard/lessons/${lessonId}/edit`}>
              <Pencil size={14} aria-hidden="true" /> {t('editShort')}
            </Link>
          </DropdownMenuItem>
          {history.length > 0 && (
            <DropdownMenuItem
              className={itemClass}
              onSelect={() => historyTrigger.current?.click()}
            >
              <History size={14} aria-hidden="true" /> {t('historyButton')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            className={`${itemClass} text-[var(--danger)]`}
            onSelect={() => deleteHolder.current?.querySelector('button')?.click()}
          >
            <Trash2 size={14} aria-hidden="true" /> {t('deleteLesson')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {history.length > 0 && (
        <RevisionHistoryModal
          history={history}
          triggerButton={
            <button ref={historyTrigger} type="button" tabIndex={-1} aria-hidden="true" hidden />
          }
        />
      )}
      <span ref={deleteHolder} hidden>
        <LessonDeleteButton lessonId={lessonId} />
      </span>
    </>
  );
};
