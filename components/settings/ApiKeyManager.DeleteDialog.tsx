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
import type { ApiKey } from './api-key-manager.types';

interface Props {
  /** The key waiting for confirmation; `null` keeps the dialog closed. */
  target: ApiKey | null;
  onCancel: () => void;
  onConfirm: (key: ApiKey) => void;
}

/** Confirmation before a key is deleted (design v2 3c), instead of the browser `confirm()`. */
export function ApiKeyManagerDeleteDialog({ target, onCancel, onConfirm }: Props) {
  const t = useTranslations('Settings');

  return (
    <AlertDialog open={target !== null} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('apiKeysDeleteDialogTitle', { name: target?.name ?? '' })}
          </AlertDialogTitle>
          <AlertDialogDescription>{t('apiKeysDeleteConfirm')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('apiKeysDeleteCancel')}</AlertDialogCancel>
          <AlertDialogAction onClick={() => target && onConfirm(target)}>
            {t('apiKeysDeleteConfirmButton')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
