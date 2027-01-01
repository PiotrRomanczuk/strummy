'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { endCollaboration } from '@/app/actions/teacher-student-links';

import { OV_LINK_DANGER, OvRow } from './overview/StudentDetail.OverviewCard';

type DialogProps = {
  isOpen: boolean;
  isPending: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: () => void;
};

const EndDialog = ({ isOpen, isPending, onOpenChange, onConfirm }: DialogProps) => {
  const t = useTranslations('Users');
  return (
    <AlertDialog open={isOpen} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('collaborationConfirmPrompt')}</AlertDialogTitle>
          <AlertDialogDescription>{t('collaborationBody')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('cancelButton')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(event) => {
              event.preventDefault();
              onConfirm();
            }}
          >
            {isPending ? t('collaborationEnding') : t('collaborationConfirmButton')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

type Props = { studentId: string };

/** The viewer teaches this student: a row with "End…" that asks in a dialog before ending (#1073). */
export const StudentCollaborationCard = ({ studentId }: Props) => {
  const t = useTranslations('Users');
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const handleEnd = () => {
    setError('');
    startTransition(async () => {
      const result = await endCollaboration({ studentId });
      if (result.error) {
        setError(t('collaborationErrorFallback'));
        setIsOpen(false);
        return;
      }
      router.push('/dashboard/users');
    });
  };

  return (
    <div data-testid="student-collaboration">
      <OvRow>
        <div className="min-w-0 flex-1">
          <b className="font-semibold">{t('collaborationEyebrow')}</b>
          <p className="text-[13px] text-[var(--ink-3)]">{t('collaborationTitle')}</p>
        </div>
        <Button
          variant="link"
          className={cn(OV_LINK_DANGER, 'h-auto p-0')}
          aria-label={t('collaborationEndButton')}
          onClick={() => setIsOpen(true)}
        >
          {t('collaborationEndLink')}
        </Button>
      </OvRow>
      {error && (
        <p role="alert" className="px-[18px] pb-3 text-[13px] text-[var(--danger)]">
          {error}
        </p>
      )}
      <EndDialog
        isOpen={isOpen}
        isPending={isPending}
        onOpenChange={setIsOpen}
        onConfirm={handleEnd}
      />
    </div>
  );
};
