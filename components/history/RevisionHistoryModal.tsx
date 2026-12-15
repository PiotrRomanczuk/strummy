'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { formatLessonDateTime } from '@/components/lessons/lesson-format.helpers';

export type RevisionHistoryEntry = {
  id: string;
  changeType: string;
  label: string;
  changedAt: string;
  changedBy?: string | null;
  changedByName?: string | null;
  previousData?: Record<string, unknown> | null;
  newData?: Record<string, unknown> | null;
  notes?: string | null;
};

type Translate = (key: string, values?: Record<string, string>) => string;

const statusOf = (data: Record<string, unknown> | null | undefined): string | null =>
  typeof data?.status === 'string' ? data.status : null;

/** Known lesson statuses read from the translations; any other value is shown as stored. */
const STATUS_KEYS: Record<string, string> = {
  SCHEDULED: 'statusScheduled',
  IN_PROGRESS: 'statusInProgress',
  COMPLETED: 'statusCompleted',
  CANCELLED: 'statusCancelled',
};

const statusText = (status: string, t: Translate): string => {
  const key = STATUS_KEYS[status.toUpperCase()];
  return key ? t(key) : status.replace(/_/g, ' ');
};

/**
 * One line describing the change, without a data diff. Known change types
 * come from the translations; an unknown one keeps the label the query gave.
 */
const describeChange = (entry: RevisionHistoryEntry, t: Translate): string => {
  if (entry.changeType === 'created') return t('historyCreated');
  const next = statusOf(entry.newData);
  if (entry.changeType === 'status_changed' && next) {
    const previous = statusOf(entry.previousData);
    return previous
      ? t('historyStatusFromTo', { from: statusText(previous, t), to: statusText(next, t) })
      : t('historyStatusChanged', { to: statusText(next, t) });
  }
  return entry.label;
};

/** "Historia zmian": a timeline of what changed, who changed it and when. */
export function RevisionHistoryModal({
  history,
  triggerButton,
  title,
}: {
  history: RevisionHistoryEntry[];
  triggerButton: React.ReactNode;
  /** Overrides "Revision history" where only some changes are logged (#3750). */
  title?: string;
}) {
  const t = useTranslations('Lessons') as Translate;
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{triggerButton}</DialogTrigger>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="max-h-[80vh] gap-0 overflow-y-auto rounded-[14px] border-[var(--rule)] bg-[var(--card)] p-6 text-[var(--ink)] sm:max-w-[440px]"
      >
        <DialogHeader className="flex-row items-center justify-between gap-3">
          <DialogTitle className="font-[family-name:var(--serif)] text-[22px] font-normal">
            {title ?? t('historyTitle')}
          </DialogTitle>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="sm">
              {t('historyClose')}
            </Button>
          </DialogClose>
        </DialogHeader>
        {history.length === 0 ? (
          <p data-testid="revision-history-empty" className="mt-4 text-[13px] text-[var(--ink-3)]">
            {t('historyEmpty')}
          </p>
        ) : (
          <ol
            data-testid="revision-history-list"
            className="m-0 mt-4 flex list-none flex-col gap-4 border-l border-[var(--rule)] p-0 pl-4"
          >
            {history.map((entry) => (
              <li key={entry.id} className="relative">
                <span
                  aria-hidden="true"
                  className="absolute -left-[21px] top-1.5 size-2 rounded-full bg-[var(--gold-2)]"
                />
                <div className="text-[13.5px] font-medium text-[var(--ink)]">
                  {describeChange(entry, t)}
                </div>
                <div className="text-[12.5px] text-[var(--ink-3)]">
                  {entry.changedByName ? `${entry.changedByName} · ` : ''}
                  {formatLessonDateTime(entry.changedAt, locale)}
                </div>
                {entry.notes && (
                  <div className="mt-1 text-[12.5px] italic text-[var(--ink-2)]">{entry.notes}</div>
                )}
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
