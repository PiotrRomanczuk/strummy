'use client';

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

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
};

/** "Cancel this assignment?" confirmation, opened from the toolbar's More menu. */
export const AssignmentDetailCancelDialog = ({ open, onOpenChange, onConfirm }: Props) => {
  const t = useTranslations('Assignments');

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('statusActionsCancelDialogTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('detailCancelDialogDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('templateEditKeepButton')}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>
            {t('statusActionsConfirmCancelButton')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
