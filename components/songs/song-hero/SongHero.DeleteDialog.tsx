'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';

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
import { buttonVariants } from '@/components/ui/button';
import { deleteSong } from '@/app/actions/songs';

import { songDeleteMessageKey } from './song-delete.helpers';

type Props = {
  songId: string;
  songTitle: string;
  /** Students with the song in their repertoire; omitted when unknown. */
  studentCount?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

/** "Delete song" confirmation (design v2 1d): says what disappears and what stays. */
export const SongHeroDeleteDialog = ({
  songId,
  songTitle,
  studentCount,
  open,
  onOpenChange,
}: Props) => {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const handleDelete = () => {
    setError(null);
    startTransition(async () => {
      const result = await deleteSong(songId);
      if (result.success) {
        onOpenChange(false);
        router.push('/dashboard/songs');
      } else {
        setError(d(songDeleteMessageKey(result.error)));
      }
    });
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{d('deleteTitle', { title: songTitle })}</AlertDialogTitle>
          <AlertDialogDescription>
            {studentCount ? d('deleteBodyStudents', { count: studentCount }) : d('deleteBody')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              handleDelete();
            }}
            disabled={isPending}
            data-testid="delete-confirm-button"
            className={buttonVariants({ variant: 'destructive' })}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : t('deleteSongLink')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
