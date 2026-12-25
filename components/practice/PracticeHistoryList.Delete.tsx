'use client';

import { useCallback, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { deletePracticeSession } from '@/app/actions/practice';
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

type Props = {
  sessionId: string;
  /** "Wonderwall · 15 min · dziś, 18:02" — what the confirmation names. */
  description: string;
};

/** "Usuń" for a session of today, behind a confirmation that names the session. */
export function PracticeHistoryDelete({ sessionId, description }: Props) {
  const t = useTranslations('Practice');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleDelete = useCallback(() => {
    startTransition(async () => {
      const result = await deletePracticeSession(sessionId).catch(() => ({
        error: t('removeError'),
      }));
      // The action's text is already Polish and fixed (#2897).
      if ('error' in result) {
        toast.error(result.error);
        return;
      }
      toast.success(t('removedToast'));
      router.refresh();
    });
  }, [sessionId, router, t]);

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" size="sm" loading={isPending} className="shrink-0">
          {t('removeButton')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('confirmRemoveTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t('cancelButton')}</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleDelete}
            className="bg-destructive text-white hover:bg-destructive/90"
          >
            {t('removeButton')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
