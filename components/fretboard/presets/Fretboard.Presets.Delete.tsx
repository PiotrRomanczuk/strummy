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

/** Design v2 1f: "Delete preset “name”?" before anything is removed. */
export const FretboardPresetsDelete = ({
  name,
  onConfirm,
  onCancel,
}: {
  /** The preset awaiting confirmation; null keeps the dialog closed. */
  name: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}) => {
  const t = useTranslations('Fretboard.presets');
  return (
    <AlertDialog open={name !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent data-testid="fb-preset-delete-dialog">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('deleteTitle', { name: name ?? '' })}</AlertDialogTitle>
          <AlertDialogDescription>{t('deleteBody')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{t('deleteConfirm')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
