import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { cn } from '@/lib/utils';
import { getStatusEntry } from '@/lib/utils/status-dictionary';
import type { AssignmentStatus } from '@/schemas/AssignmentSchema';
import { assignmentStatusLabel } from '@/lib/services/assignments-queries';
import { formatLongDate } from './assignment-detail.helpers';

type Props = {
  title: string;
  status: AssignmentStatus;
  dueDate: string | null;
  studentId: string;
  studentDisplay: string;
  /** Owning student reading their own homework: no "for <me>" attribution. */
  isStudentView: boolean;
  dailyTargetMinutes: number | null;
};

/** Status chip, serif title and the "for <student> · due <date>" line. */
export const AssignmentDetailHeader = async ({
  title,
  status,
  dueDate,
  studentId,
  studentDisplay,
  isStudentView,
  dailyTargetMinutes,
}: Props) => {
  const [t, locale] = await Promise.all([getTranslations('Assignments'), getLocale()]);
  const isOverdue = status === 'overdue';

  return (
    <header className="flex flex-col gap-2">
      <div>
        <StatusBadge
          status={status}
          entry={getStatusEntry('assignment', status)}
          labelMap={{ [status]: assignmentStatusLabel(status, t) }}
        />
      </div>
      <h1 className="font-serif text-[28px] font-normal italic leading-[1.1] tracking-tight text-balance md:text-[40px]">
        {title}
      </h1>
      <p className="text-sm text-muted-foreground">
        {!isStudentView && (
          <>
            {t('detailForPrefix')}{' '}
            <Link
              href={`/dashboard/users/${studentId}`}
              className="font-medium text-foreground hover:underline max-md:-my-3.5 max-md:inline-flex max-md:min-h-11 max-md:items-center"
            >
              {studentDisplay}
            </Link>{' '}
            ·{' '}
          </>
        )}
        <span className={cn(isOverdue && 'font-medium text-destructive')}>
          {t('detailDueLabel')} {formatLongDate(dueDate, locale)}
        </span>
        {isStudentView && dailyTargetMinutes != null && (
          <> · {t('createFormMinPerDay', { minutes: dailyTargetMinutes })}</>
        )}
      </p>
    </header>
  );
};
