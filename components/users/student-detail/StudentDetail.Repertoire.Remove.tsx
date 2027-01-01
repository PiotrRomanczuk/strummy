'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { removeFromRepertoireAction } from '@/app/actions/repertoire';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import type { StudentRepertoireRow } from '@/lib/services/student-detail-queries';

type Props = {
  row: Pick<StudentRepertoireRow, 'id' | 'songTitle'>;
  /** Shown under the row; null when a new attempt starts. */
  onError: (message: string | null) => void;
};

/**
 * The removal and where the keyboard focus goes. While it works the button is
 * `aria-disabled`, not `disabled`: the closing dialog hands the focus back to
 * it. If the focus was lost with the row, it moves to the card's heading.
 */
function useRemoval({ row, onError }: Props) {
  const t = useTranslations('Users');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const triggerRef = useRef<HTMLButtonElement>(null);
  /** A ref, not state: the closing dialog still takes a second click on "Remove". */
  const progress = useRef<'idle' | 'running' | 'removed'>('idle');

  // On unmount, when the row is really gone: until then the dialog may still give
  // the focus back. Someone already busy elsewhere on the page keeps their focus.
  useEffect(() => {
    const heading = triggerRef.current?.closest('section')?.querySelector('h2');
    return () => {
      const isFocusLost = document.activeElement === document.body;
      if (progress.current === 'removed' && isFocusLost) heading?.focus({ preventScroll: true });
    };
  }, []);

  const remove = () => {
    if (progress.current !== 'idle') return;
    progress.current = 'running';
    onError(null);
    startTransition(async () => {
      const result = await removeFromRepertoireAction(row.id).catch(() => null);
      if (!result || 'error' in result) {
        progress.current = 'idle';
        onError(t('repertoireRemoveFailed'));
        return;
      }
      progress.current = 'removed';
      router.refresh();
    });
  };

  return { remove, isPending, triggerRef };
}

/** Trash button of a repertoire row. It deletes the entry for good, so it asks first. */
export const RemoveFromRepertoire = ({ row, onError }: Props) => {
  const t = useTranslations('Users');
  const [isOpen, setIsOpen] = useState(false);
  const { remove, isPending, triggerRef } = useRemoval({ row, onError });

  return (
    <AlertDialog open={isOpen} onOpenChange={(open) => setIsOpen(open && !isPending)}>
      <AlertDialogTrigger asChild>
        <Button
          ref={triggerRef}
          type="button"
          variant="ghost"
          size="icon"
          aria-disabled={isPending}
          aria-label={t('repertoireRemoveLabel', { title: row.songTitle })}
          className="size-11 shrink-0 text-muted-foreground hover:text-destructive aria-disabled:cursor-wait aria-disabled:opacity-50"
        >
          <Trash2 aria-hidden="true" className="size-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('repertoireRemoveTitle', { title: row.songTitle })}
          </AlertDialogTitle>
          <AlertDialogDescription>{t('repertoireRemoveDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('repertoireRemoveKeep')}</AlertDialogCancel>
          <AlertDialogAction onClick={remove}>{t('repertoireRemoveConfirm')}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
