'use client';

import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { CourseLevelPicker } from './CourseForm.Level';
import { CoursePublishRow } from './CourseForm.Publish';

export const COURSE_TITLE_MAX = 255;

export interface CourseFormValues {
  title: string;
  description: string;
  level: string;
  is_published: boolean;
}

interface FieldsProps {
  values: CourseFormValues;
  onChange: (values: CourseFormValues) => void;
  titleError?: string;
}

/** Single-page course fields, design v2 3a: title + counter, description, level, publish. */
export function CourseFormFields({ values, onChange, titleError }: FieldsProps) {
  const t = useTranslations('Theory');
  const set = <K extends keyof CourseFormValues>(key: K, value: CourseFormValues[K]) =>
    onChange({ ...values, [key]: value });

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="course-title">{t('courseFormCourseTitleLabel')}</Label>
          <span className="text-xs text-muted-foreground" aria-hidden="true">
            {t('courseFormTitleCounter', { count: values.title.length })}
          </span>
        </div>
        <Input
          id="course-title"
          value={values.title}
          maxLength={COURSE_TITLE_MAX}
          onChange={(e) => set('title', e.target.value)}
          placeholder={t('courseFormTitlePlaceholder')}
          aria-invalid={Boolean(titleError)}
          aria-describedby={titleError ? 'course-title-error' : undefined}
        />
        {titleError && (
          <p id="course-title-error" className="text-xs text-destructive">
            {titleError}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="course-description">{t('courseFormDescriptionLabel')}</Label>
        <Textarea
          id="course-description"
          value={values.description}
          onChange={(e) => set('description', e.target.value)}
          placeholder={t('courseFormDescriptionPlaceholder')}
          rows={4}
          className="resize-none"
        />
      </div>

      <CourseLevelPicker value={values.level} onChange={(level) => set('level', level)} />

      <CoursePublishRow
        isPublished={values.is_published}
        onChange={(checked) => set('is_published', checked)}
      />
    </div>
  );
}
