'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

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
import { ToneBadge } from '@/components/shared/ToneBadge';
import { cn } from '@/lib/utils';
import type { StudentLink } from '@/lib/services/teacher-student-assign';

import { OV_LINK_DANGER, OvRow } from '../overview/StudentDetail.OverviewCard';
import { formatDate } from '../student-detail.shared';

type DialogProps = {
  name: string;
  isOpen: boolean;
  isPending: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirm: () => void;
};

const EndLinkDialog = ({ name, isOpen, isPending, onOpenChange, onConfirm }: DialogProps) => {
  const t = useTranslations('Users');
  return (
    <AlertDialog open={isOpen} onOpenChange={(next) => !isPending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('collaborationAdminEndPrompt', { name })}</AlertDialogTitle>
          <AlertDialogDescription>{t('collaborationAdminEndBody')}</AlertDialogDescription>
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

type Props = {
  link: StudentLink;
  isPending: boolean;
  onEnd: (teacherId: string, onDone: () => void) => void;
};

/** One collaboration: teacher, active/ended, dates, and "End…" with a confirmation for an active one. */
export const CollaborationLinkRow = ({ link, isPending, onEnd }: Props) => {
  const t = useTranslations('Users');
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const isActive = link.endedAt === null;
  const start = formatDate(link.createdAt, locale);
  const dates = isActive
    ? t('collaborationAdminSince', { date: start })
    : t('collaborationAdminPeriod', { start, end: formatDate(link.endedAt, locale) });

  return (
    <OvRow className="flex-wrap">
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2">
          <b className="font-semibold">{link.teacherName}</b>
          <ToneBadge tone={isActive ? 'success' : 'neutral'}>
            {isActive ? t('collaborationAdminActive') : t('collaborationAdminEnded')}
          </ToneBadge>
        </p>
        <p className="text-[13px] text-[var(--ink-3)]">{dates}</p>
      </div>
      {isActive && (
        <Button
          variant="link"
          className={cn(OV_LINK_DANGER, 'h-auto p-0')}
          aria-label={t('collaborationAdminEndButton', { name: link.teacherName })}
          disabled={isPending}
          onClick={() => setIsOpen(true)}
        >
          {t('collaborationEndLink')}
        </Button>
      )}
      <EndLinkDialog
        name={link.teacherName}
        isOpen={isOpen}
        isPending={isPending}
        onOpenChange={setIsOpen}
        onConfirm={() => onEnd(link.teacherId, () => setIsOpen(false))}
      />
    </OvRow>
  );
};
