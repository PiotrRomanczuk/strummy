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
  /** Opens the archive dialog; absent when the student cannot be archived here. */
  onArchive?: () => void;
};

/** Runs the delete and keeps its answer: gone, kept because of sales, or failed. */
const useDeleteShadow = (userId: string) => {
  const t = useTranslations('Users');
  const router = useRouter();
  const [error, setError] = useState('');
  const [hasSales, setHasSales] = useState(false);
  const [isPending, startTransition] = useTransition();

  const remove = useCallback(() => {
    setError('');
    startTransition(async () => {
      try {
        const refused = await deleteShadowUser(userId);
        if (refused) {
          setHasSales(true);
          return;
        }
        router.push('/dashboard/users');
      } catch {
        // Next strips the text of a thrown error in production: show our own.
        setError(t('deleteShadowErrorFallback'));
      }
    });
  }, [userId, router, t]);

  return { error, hasSales, isPending, remove };
};

/**
 * Confirmation for removing a profile that has no account (shadow), via the
 * `deleteShadowUser` server action. Opened from the card's "More" menu. A
 * student with sales is kept, so the dialog then offers archiving instead.
 */
export const DeleteShadowDialog = ({ userId, isOpen, onOpenChange, onArchive }: Props) => {
  const t = useTranslations('Users');
  const { error, hasSales, isPending, remove } = useDeleteShadow(userId);

  const handleArchive = () => {
    onOpenChange(false);
    onArchive?.();
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('detailDeleteProfileTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('detailDeleteProfileDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        {(error || hasSales) && (
          <p role="alert" className="text-sm text-[var(--danger)]">
            {hasSales ? t('deleteShadowHasSales') : error}
          </p>
        )}
        {hasSales && onArchive && (
          <p className="text-sm text-muted-foreground">{t('deleteShadowArchiveHint')}</p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancelButton')}</AlertDialogCancel>
          {hasSales && onArchive && (
            <AlertDialogAction data-testid="delete-shadow-archive" onClick={handleArchive}>
              {t('deleteShadowArchiveInstead')}
            </AlertDialogAction>
          )}
          {!hasSales && (
            <AlertDialogAction
              disabled={isPending}
              data-testid="delete-shadow-confirm"
              onClick={(e) => {
                // Keep the dialog open until the action answers.
                e.preventDefault();
                remove();
              }}
            >
              {isPending ? t('deleteShadowDeletingLabel') : t('deleteShadowYesButton')}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
