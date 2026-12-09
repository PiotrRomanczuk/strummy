'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { updateAssignmentStatusAction } from '@/app/actions/assignment-status';
import { RevisionHistoryModal } from '@/components/history/RevisionHistoryModal';
import type { AssignmentHistoryEntry } from '@/lib/services/assignment-detail-queries';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AssignmentDetailCancelDialog } from './AssignmentDetail.CancelDialog';
import { AssignmentDetailNotices } from './AssignmentDetail.Notices';
import { useSaveAsTemplate } from './useSaveAsTemplate';

type Props = {
  assignmentId: string;
  canManage: boolean;
  /** The current status allows the `cancelled` transition. */
  canCancel: boolean;
  history: AssignmentHistoryEntry[];
};

/** Back link + (for managers) Edit and the "More" menu, with the notices they produce. */
export const AssignmentDetailToolbar = ({ assignmentId, canManage, canCancel, history }: Props) => {
  const t = useTranslations('Assignments');
  const router = useRouter();
  const historyTrigger = useRef<HTMLButtonElement>(null);
  const [isCancelOpen, setIsCancelOpen] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const template = useSaveAsTemplate(assignmentId);

  const confirmCancel = async () => {
    setCancelError('');
    const result = await updateAssignmentStatusAction(assignmentId, 'cancelled');
    if ('error' in result) {
      setCancelError(t(`actionErrors.${result.error}`));
      return;
    }
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/dashboard/assignments"
          className="text-sm text-muted-foreground hover:text-foreground max-md:-my-3.5 max-md:inline-flex max-md:min-h-11 max-md:items-center"
        >
          {t('detailBackLink')}
        </Link>
        {canManage && (
          <div className="flex items-center gap-2">
            <Button asChild variant="secondary" size="sm">
              <Link href={`/dashboard/assignments/${assignmentId}/edit`}>
                {t('detailEditLink')}
              </Link>
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="secondary" size="sm">
                  {t('detailMoreMenu')}
                  <ChevronDown aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={template.isPending} onSelect={template.save}>
                  {t('detailSaveAsTemplateButton')}
                </DropdownMenuItem>
                {history.length > 0 && (
                  <DropdownMenuItem onSelect={() => historyTrigger.current?.click()}>
                    {t('detailViewHistory')}
                  </DropdownMenuItem>
                )}
                {canCancel && (
                  <DropdownMenuItem variant="destructive" onSelect={() => setIsCancelOpen(true)}>
                    {t('statusActionsCancelAssignment')}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
      {canManage && (
        <>
          {history.length > 0 && (
            <RevisionHistoryModal
              history={history}
              triggerButton={
                <button ref={historyTrigger} type="button" className="sr-only" tabIndex={-1}>
                  {t('detailViewHistory')}
                </button>
              }
            />
          )}
          <AssignmentDetailCancelDialog
            open={isCancelOpen}
            onOpenChange={setIsCancelOpen}
            onConfirm={confirmCancel}
          />
          <AssignmentDetailNotices
            template={template.state}
            onRetry={template.save}
            cancelError={cancelError}
          />
        </>
      )}
    </div>
  );
};
