'use client';

import { useTranslations } from 'next-intl';

import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import type { LeadFieldsProps } from './TeacherLeadForm.Fields';
import { INPUT, LABEL } from './teacher-lead-form.styles';

const MAX_PAIN = 1000;

export const TeacherLeadPain = ({
  values,
  errors,
  disabled,
  onChange,
  onBlur,
}: LeadFieldsProps) => {
  const t = useTranslations('ForTeachers');

  return (
    <div className="space-y-1.5">
      <Label htmlFor="lead-pain" className={LABEL}>
        {t('form.pain.label')}
      </Label>
      <Textarea
        id="lead-pain"
        data-testid="lead-pain"
        rows={4}
        className={`${INPUT} h-auto min-h-24`}
        value={values.biggestPain}
        disabled={disabled}
        aria-invalid={errors.biggestPain ? true : undefined}
        aria-describedby="lead-pain-hint"
        placeholder={t('form.pain.placeholder')}
        onChange={(e) => onChange('biggestPain', e.target.value)}
        onBlur={() => onBlur('biggestPain')}
      />
      <p
        id="lead-pain-hint"
        className="flex justify-between gap-3 text-[12.5px] text-[var(--ink-3)]"
      >
        <span className="text-[var(--danger)]">
          {errors.biggestPain ? t(errors.biggestPain) : ''}
        </span>
        <span data-testid="lead-pain-count">
          {values.biggestPain.length} / {MAX_PAIN}
        </span>
      </p>
    </div>
  );
};
