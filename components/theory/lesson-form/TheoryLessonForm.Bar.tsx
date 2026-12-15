'use client';

import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Deleting a chapter fails on the database side today, like deleting a course
 * (OpenProject #3432), so the form hides the option until that is fixed.
 * Flip to true with the fix.
 */
const IS_LESSON_DELETE_ENABLED = false;

interface BarProps {
  isEdit: boolean;
  isSubmitting: boolean;
  onCancel: () => void;
  onDelete: () => void;
}

/** "Delete chapter…" as a text button; a phone shows it in the page, a desktop in the bar. */
export function LessonDeleteButton({
  className,
  disabled,
  onClick,
}: {
  className: string;
  disabled: boolean;
  onClick: () => void;
}) {
  const t = useTranslations('Theory');
  return (
    <Button
      type="button"
      variant="ghost"
      className={`text-destructive hover:text-destructive ${className}`}
      disabled={disabled}
      onClick={onClick}
    >
      {t('lessonFormDeleteButton')}
    </Button>
  );
}

/**
 * Action bar: sticky above the app's bottom nav (4rem + safe area) on phones,
 * inline and right-aligned on desktop.
 */
export function TheoryLessonBar({ isEdit, isSubmitting, onCancel, onDelete }: BarProps) {
  const t = useTranslations('Theory');
  const submitLabel = isSubmitting
    ? t('lessonFormSavingButton')
    : isEdit
      ? t('lessonFormSaveButton')
      : t('lessonFormCreateButton');
  const canDelete = isEdit && IS_LESSON_DELETE_ENABLED;

  return (
    <>
      {canDelete && (
        <LessonDeleteButton className="md:hidden" disabled={isSubmitting} onClick={onDelete} />
      )}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex gap-3 border-t border-border bg-background/95 p-3 backdrop-blur max-md:[&>button]:flex-1 md:static md:justify-end md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        {canDelete && (
          <LessonDeleteButton
            className="max-md:hidden md:mr-auto"
            disabled={isSubmitting}
            onClick={onDelete}
          />
        )}
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onCancel}>
          {t('lessonFormCancelButton')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
          {submitLabel}
        </Button>
      </div>
    </>
  );
}
