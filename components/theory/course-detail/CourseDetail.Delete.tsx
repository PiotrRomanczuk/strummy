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
import { deleteTheoryCourse } from '@/app/dashboard/theory/actions';

interface CourseDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  courseId: string;
  title: string;
  chapterCount: number;
  studentCount: number;
}

/** Delete confirmation (design v2 2b): says how many chapters and students are affected. */
export function CourseDeleteDialog({
  open,
  onOpenChange,
  courseId,
  title,
  chapterCount,
  studentCount,
}: CourseDeleteDialogProps) {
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
    const result = await deleteTheoryCourse(courseId).catch(() => ({ success: false as const }));
    if (!result.success) {
      setIsDeleting(false);
      setHasError(true);
      return;
    }
    toast.success(t('courseDeletedToast'));
    router.push('/dashboard/theory');
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('courseDeleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('courseDeleteBody', {
              title,
              chapters: t('courseDeleteChapters', { count: chapterCount }),
              students: t('courseDeleteStudents', { count: studentCount }),
            })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {hasError && <FormAlert message={t('courseDeleteError')} />}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isDeleting}>{t('courseDeleteCancel')}</AlertDialogCancel>
          <Button variant="destructive" disabled={isDeleting} onClick={handleDelete}>
            {isDeleting ? t('courseDeleting') : t('courseDeleteConfirm')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
