import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';
import type { AssignmentListCounts } from '@/lib/services/assignment-list-params';
import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';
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
    <div className="mb-5">
      <ListPageHeader
        eyebrow={t('listEyebrowTeacher')}
        title={t('listPageTitle')}
        subtitle={
          <>
            <strong className="font-medium text-foreground">{open}</strong> {t('listSummaryOpen')} ·{' '}
            <span className={cn(counts.overdue > 0 && 'text-destructive')}>
              {counts.overdue} {t('listSummaryOverdue')}
            </span>{' '}
            · {counts.completed} {t('listSummaryCompleted')}
          </>
        }
        extraActions={
          SHOW_ASSIGNMENT_EXTRAS &&
          canCreate && (
            <Button variant="outline" asChild>
              <Link href="/dashboard/assignments/templates">{t('listTemplatesLink')}</Link>
            </Button>
          )
        }
        action={
          canCreate
            ? { label: t('listNewAssignmentButton'), href: '/dashboard/assignments/new' }
            : undefined
        }
      />
    </div>
  );
};
