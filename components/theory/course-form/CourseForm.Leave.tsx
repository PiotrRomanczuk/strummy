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

interface LeaveDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}

/** "Leave without saving?" confirmation for the edit form's Cancel button. */
export function CourseFormLeaveDialog({ open, onOpenChange, onConfirm }: LeaveDialogProps) {
  const t = useTranslations('Theory');

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('courseFormLeaveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('courseFormLeaveBody')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('courseFormLeaveStay')}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{t('courseFormLeaveConfirm')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
