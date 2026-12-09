import Link from 'next/link';
import { Plus } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { buttonVariants } from '@/components/ui/button';
import type { AssignmentListCounts } from '@/lib/services/assignment-list-params';
import { cn } from '@/lib/utils';

type Props = {
  counts: AssignmentListCounts;
  canCreate?: boolean;
};

/** Design v2 1a: eyebrow, title, counts line, "Szablony" and "+ Nowe zadanie". */
export const AssignmentsListHeader = async ({ counts, canCreate }: Props) => {
  const t = await getTranslations('Assignments');
  const open = counts.not_started + counts.in_progress + counts.overdue;

  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
          {t('listEyebrowTeacher')}
        </div>
        <h1 className="mt-1 font-[family-name:var(--serif)] text-[28px] font-normal tracking-[-0.02em] md:text-[38px]">
          {t('listPageTitle')}
        </h1>
        <div className="mt-1.5 text-[13px] text-[var(--ink-3)]">
          <strong className="font-medium text-[var(--ink-2)]">{open}</strong> {t('listSummaryOpen')}{' '}
          ·{' '}
          <span className={cn(counts.overdue > 0 && 'text-[var(--danger)]')}>
            {counts.overdue} {t('listSummaryOverdue')}
          </span>{' '}
          · {counts.completed} {t('listSummaryCompleted')}
        </div>
      </div>
      {canCreate && (
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard/assignments/templates"
            className={buttonVariants({ variant: 'outline' })}
          >
            {t('listTemplatesLink')}
          </Link>
          <Link href="/dashboard/assignments/new" className={buttonVariants()}>
            <Plus aria-hidden="true" />
            {t('listNewAssignmentButton')}
          </Link>
        </div>
      )}
    </div>
  );
};
