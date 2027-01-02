'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import FormAlert from '@/components/shared/FormAlert';
import { deleteTheoryLesson } from '@/app/dashboard/theory/actions';

interface LessonDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  lessonId: string;
  title: string;
}

/** Delete confirmation for a chapter; on success back to the course with a toast. */
export function TheoryLessonDeleteDialog({
  open,
  onOpenChange,
  courseId,
  lessonId,
  title,
}: LessonDeleteDialogProps) {
  const t = useTranslations('Theory');
  const router = useRouter();
  const [isDeleting, setIsDeleting] = useState(false);
  const [hasError, setHasError] = useState(false);

  const handleOpenChange = (next: boolean) => {
    if (isDeleting) return;
    if (!next) setHasError(false);
    onOpenChange(next);
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    setHasError(false);
    // A lost connection rejects the call: the same as a refusal, so the dialog unlocks.
    const result = await deleteTheoryLesson(lessonId, courseId).catch(() => ({
      success: false as const,
    }));
    if (!result.success) {
      setIsDeleting(false);
      setHasError(true);
      return;
    }
    toast.success(t('lessonDeletedToast'));
    router.push(`/dashboard/theory/${courseId}`);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('lessonDeleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>{t('lessonDeleteBody', { title })}</AlertDialogDescription>
        </AlertDialogHeader>
        {hasError && <FormAlert message={t('lessonDeleteError')} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{t('lessonDeleteCancel')}</AlertDialogCancel>
          <Button variant="destructive" disabled={isDeleting} onClick={handleDelete}>
            {isDeleting ? t('lessonDeleting') : t('lessonDeleteConfirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
