'use client';

import { useTranslations } from 'next-intl';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { TheoryLessonContent } from './TheoryLessonForm.Content';

export const LESSON_TITLE_MAX = 255;
export const LESSON_EXCERPT_MAX = 500;

export interface LessonValues {
  title: string;
  content: string;
  excerpt: string;
  is_published: boolean;
}

interface FieldsProps {
  values: LessonValues;
  onChange: (values: LessonValues) => void;
  titleError?: string;
  excerptError?: string;
}

interface CountedInputProps {
  id: string;
  label: string;
  value: string;
  max: number;
  placeholder: string;
  error?: string;
  onChange: (value: string) => void;
}

function CountedInput({ id, label, value, max, placeholder, error, onChange }: CountedInputProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        <span className="text-xs text-muted-foreground" aria-hidden="true">
          {value.length}/{max}
        </span>
      </div>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Chapter fields, design v2 3a: title, excerpt (both with counters), content tabs, publish. */
export function TheoryLessonFields({ values, onChange, titleError, excerptError }: FieldsProps) {
  const t = useTranslations('Theory');
  const set = <K extends keyof LessonValues>(key: K, value: LessonValues[K]) =>
    onChange({ ...values, [key]: value });

  return (
    <div className="space-y-5">
      <CountedInput
        id="lesson-title"
        label={t('lessonFormTitleLabel')}
        value={values.title}
        max={LESSON_TITLE_MAX}
        placeholder={t('lessonFormTitlePlaceholder')}
        error={titleError}
        onChange={(v) => set('title', v)}
      />
      <CountedInput
        id="lesson-excerpt"
        label={t('lessonFormExcerptLabel')}
        value={values.excerpt}
        max={LESSON_EXCERPT_MAX}
        placeholder={t('lessonFormExcerptPlaceholder')}
        error={excerptError}
        onChange={(v) => set('excerpt', v)}
      />
      <TheoryLessonContent value={values.content} onChange={(v) => set('content', v)} />
      <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4">
        <div>
          <Label htmlFor="lesson-published" className="text-sm">
            {t('lessonFormPublishLabel')}
          </Label>
          <p className="text-xs text-muted-foreground">
            {values.is_published ? t('lessonFormPublishHint') : t('lessonFormDraftHint')}
          </p>
        </div>
        <Switch
          id="lesson-published"
          checked={values.is_published}
          onCheckedChange={(checked) => set('is_published', checked)}
        />
      </div>
    </div>
  );
}
