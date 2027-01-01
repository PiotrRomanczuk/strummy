'use client';

import { useRef } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { RevisionHistoryModal } from '@/components/history/RevisionHistoryModal';
import type { AssignmentHistoryEntry } from '@/lib/services/assignment-detail-queries';
import { Button } from '@/components/ui/button';
import { AssignmentDetailCancelDialog } from './AssignmentDetail.CancelDialog';
import { AssignmentDetailMoreMenu } from './AssignmentDetail.MoreMenu';
import { AssignmentDetailNotices } from './AssignmentDetail.Notices';
import { useCancelAssignment } from './useCancelAssignment';
import { useSaveAsTemplate } from './useSaveAsTemplate';

type Props = {
  assignmentId: string;
  canManage: boolean;
  /** The current status allows the `cancelled` transition. */
  canCancel: boolean;
  history: AssignmentHistoryEntry[];
};

/** Back to the assignments list; a 44px target on a phone. */
const BackLink = ({ label }: { label: string }) => (
  <Link
    href="/dashboard/assignments"
    className="text-sm text-muted-foreground hover:text-foreground max-md:-my-3.5 max-md:inline-flex max-md:min-h-11 max-md:items-center"
  >
    {label}
  </Link>
);

/** Back link + (for managers) Edit and the "More" menu, with the notices they produce. */
export const AssignmentDetailToolbar = ({ assignmentId, canManage, canCancel, history }: Props) => {
  const t = useTranslations('Assignments');
  const historyTrigger = useRef<HTMLButtonElement>(null);
  const cancel = useCancelAssignment(assignmentId);
  const template = useSaveAsTemplate(assignmentId);
  const hasHistory = history.length > 0;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <BackLink label={t('detailBackLink')} />
        {canManage && (
          <AssignmentDetailMoreMenu
            assignmentId={assignmentId}
            hasHistory={hasHistory}
            canCancel={canCancel}
            isTemplatePending={template.isPending}
            onSaveTemplate={template.save}
            onOpenHistory={() => historyTrigger.current?.click()}
            onCancel={() => cancel.setIsOpen(true)}
          />
        )}
      </div>
      {canManage && (
        <>
          {hasHistory && (
            <RevisionHistoryModal
              history={history}
              title={t('detailStatusHistoryTitle')}
              triggerButton={
                <Button ref={historyTrigger} type="button" className="sr-only" tabIndex={-1}>
                  {t('detailViewHistory')}
                </Button>
              }
            />
          )}
          <AssignmentDetailCancelDialog
            open={cancel.isOpen}
            onOpenChange={cancel.setIsOpen}
            onConfirm={cancel.confirm}
          />
          <AssignmentDetailNotices
            template={template.state}
            onRetry={template.save}
            cancelError={cancel.error}
          />
        </>
      )}
    </div>
  );
};
