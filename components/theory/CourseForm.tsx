'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import FormAlert from '@/components/shared/FormAlert';
import { MobilePageShell } from '@/components/shared/MobilePageShell';
import { createTheoryCourse, updateTheoryCourse } from '@/app/dashboard/theory/actions';
import { CourseFormFields, type CourseFormValues } from './course-form/CourseForm.Fields';
import { CourseFormLeaveDialog } from './course-form/CourseForm.Leave';

interface CourseFormProps {
  mode: 'create' | 'edit';
  courseId?: string;
  defaultValues?: Partial<CourseFormValues>;
  /** Stored cover URL, sent back unchanged so saving does not clear it (no field in the form). */
  coverImageUrl?: string;
}

/**
 * Design v2 3a: the course form is one page (no wizard). Reuses the existing
 * `createTheoryCourse` / `updateTheoryCourse` actions; the cover URL is no
 * longer edited here (stored values stay untouched in the database).
 */
export function CourseForm({ mode, courseId, defaultValues, coverImageUrl }: CourseFormProps) {
  const router = useRouter();
  const t = useTranslations('Theory');
  const [initial] = useState<CourseFormValues>(() => ({
    title: defaultValues?.title ?? '',
    description: defaultValues?.description ?? '',
    level: defaultValues?.level ?? 'beginner',
    is_published: defaultValues?.is_published ?? false,
  }));
  const [values, setValues] = useState<CourseFormValues>(initial);
  const [titleError, setTitleError] = useState<string>();
  const [hasServerError, setHasServerError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLeaveOpen, setIsLeaveOpen] = useState(false);

  const backHref =
    mode === 'edit' && courseId ? `/dashboard/theory/${courseId}` : '/dashboard/theory';
  const isDirty = JSON.stringify(values) !== JSON.stringify(initial);

  useEffect(() => {
    if (!isDirty || isSubmitting) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isDirty, isSubmitting]);

  const handleCancel = () => {
    if (mode === 'edit' && isDirty) setIsLeaveOpen(true);
    else router.push(backHref);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHasServerError(false);
    if (!values.title.trim()) {
      setTitleError(t('courseFormTitleRequiredError'));
      return;
    }
    setTitleError(undefined);
    setIsSubmitting(true);

    const input = {
      ...values,
      description: values.description || undefined,
      cover_image_url: coverImageUrl || undefined,
    };
    const save =
      mode === 'create' ? createTheoryCourse(input) : updateTheoryCourse(courseId!, input);
    // A lost connection rejects the call: the same as a refusal, so the form unlocks.
    const result = await save.catch(() => ({ success: false as const }));

    if (!result.success) {
      setIsSubmitting(false);
      setHasServerError(true);
      return;
    }
    toast.success(mode === 'create' ? t('courseFormCreatedToast') : t('courseFormUpdatedToast'));
    const targetId = 'courseId' in result ? result.courseId : courseId;
    router.push(`/dashboard/theory/${targetId}`);
  };

  const submitLabel = isSubmitting
    ? t('courseFormSavingButton')
    : mode === 'create'
      ? t('courseFormCreateButton')
      : t('courseFormSaveButton');

  return (
    <MobilePageShell
      title={mode === 'create' ? t('courseFormNewTitle') : t('courseFormEditTitle')}
      showBack
      className="mx-auto w-full max-w-xl"
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5 pb-28 pt-4 md:pb-8">
        {hasServerError && <FormAlert message={t('courseFormServerError')} />}
        <CourseFormFields
          values={values}
          onChange={(next) => {
            setValues(next);
            if (next.title.trim()) setTitleError(undefined);
          }}
          titleError={titleError}
        />
        {/* On phones above the app's bottom nav (4rem), like the chapter form. */}
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 flex gap-3 border-t border-border bg-background/95 p-3 backdrop-blur max-md:[&>*]:flex-1 md:static md:justify-end md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={handleCancel}>
            {t('courseFormCancelButton')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting && <Loader2 className="animate-spin" aria-hidden="true" />}
            {submitLabel}
          </Button>
        </div>
      </form>
      <CourseFormLeaveDialog
        open={isLeaveOpen}
        onOpenChange={setIsLeaveOpen}
        onConfirm={() => router.push(backHref)}
      />
    </MobilePageShell>
  );
}
