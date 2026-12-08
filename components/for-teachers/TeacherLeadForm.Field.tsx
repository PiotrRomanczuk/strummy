'use client';

import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { FIELD_IDS, type ValidatedField } from './teacher-lead-form.constants';
import { INPUT, LABEL } from './teacher-lead-form.styles';

type Props = Omit<React.ComponentProps<'input'>, 'onChange'> & {
  field: ValidatedField;
  label: string;
  error?: string;
  onChange: (value: string) => void;
};

/** A labelled text input with its validation message underneath. */
export const TeacherLeadField = ({ field, label, error, onChange, ...input }: Props) => {
  const t = useTranslations('ForTeachers');
  const id = FIELD_IDS[field];

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={LABEL}>
        {label}
      </Label>
      <Input
        {...input}
        id={id}
        data-testid={id}
        className={INPUT}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && (
        <p id={`${id}-error`} className="text-[12.5px] text-[var(--danger)]">
          {t(error)}
        </p>
      )}
    </div>
  );
};
