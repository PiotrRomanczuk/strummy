'use client';

import { useCallback, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { deleteShadowUser } from '@/app/dashboard/actions';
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
  userId: string;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
};

/**
 * Confirmation for removing a profile that has no account (shadow). Same
 * server action as `DeleteShadowButton`; opened from the card's "More" menu.
 */
export const DeleteShadowDialog = ({ userId, isOpen, onOpenChange }: Props) => {
  const t = useTranslations('Users');
  const router = useRouter();
  const [error, setError] = useState('');
  const [isPending, startTransition] = useTransition();

  const handleDelete = useCallback(() => {
    setError('');
    startTransition(async () => {
      try {
        await deleteShadowUser(userId);
        router.push('/dashboard/users');
      } catch (err) {
        setError(err instanceof Error ? err.message : t('deleteShadowErrorFallback'));
      }
    });
  }, [userId, router, t]);

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('detailDeleteProfileTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('detailDeleteProfileDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-[var(--danger)]">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancelButton')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            data-testid="delete-shadow-confirm"
            onClick={(e) => {
              // Keep the dialog open until the action answers.
              e.preventDefault();
              handleDelete();
            }}
          >
            {isPending ? t('deleteShadowDeletingLabel') : t('deleteShadowYesButton')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
