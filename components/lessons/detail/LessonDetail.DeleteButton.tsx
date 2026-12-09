'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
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

/** "Usuń": confirms in a dialog, deletes, and keeps a failure visible inside the dialog. */
export const LessonDeleteButton = ({ lessonId }: { lessonId: string }) => {
  const t = useTranslations('Lessons');
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remove = async () => {
    setIsBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/lessons/${lessonId}`, { method: 'DELETE' });
      if (!res.ok) return setError(t('deleteFailed'));
    } catch {
      return setError(t('deleteFailed'));
    } finally {
      setIsBusy(false);
    }
    setIsOpen(false);
    router.push('/dashboard/lessons');
    router.refresh();
  };

  return (
    <AlertDialog
      open={isOpen}
      onOpenChange={(open) => {
        setIsOpen(open);
        if (!open) setError(null);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t('deleteLesson')}
          className="text-[var(--danger)] hover:text-[var(--danger)]"
        >
          <Trash2 size={12} strokeWidth={1.6} aria-hidden="true" /> {t('deleteShort')}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('deleteLessonTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('deleteLessonDescription')}</AlertDialogDescription>
        </AlertDialogHeader>
        {error && <FormAlert type="error" message={error} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isBusy}>{t('cancel')}</AlertDialogCancel>
          <AlertDialogAction
            disabled={isBusy}
            onClick={(event) => {
              // Radix closes the dialog on action click; keep it open so a failure stays readable.
              event.preventDefault();
              void remove();
            }}
          >
            {t('deleteLesson')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};
