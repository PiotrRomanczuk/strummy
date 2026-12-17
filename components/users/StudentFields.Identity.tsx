'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { AVATAR_COLORS, INSTRUMENTS, SKILL_LEVELS } from '@/schemas/StudentIntakeSchema';

import { StudentFormCard } from './student-form/StudentFormCard';
import { StudentSegmented } from './student-form/StudentSegmented';
import { StudentField, type StudentSectionProps } from './student-fields.shared';
import {
  fieldRowClass,
  inputClass,
  invalidInputClass,
  requiredInputClass,
} from './student-form/student-fields.styles';
import { INSTRUMENT_KEYS, LEVEL_KEYS } from './student-labels.helpers';

type SwatchesProps = Pick<StudentSectionProps, 'values' | 'onChange'> & {
  t: ReturnType<typeof useTranslations>;
};

/** Avatar colour swatches; the button is 44 pt on phones, the dot stays 22 px. */
const AvatarColorSelector = ({ values, onChange, t }: SwatchesProps) => (
  <div className="flex items-center gap-1.5 max-md:-mx-[11px] max-md:gap-0 md:min-h-[38px]">
    {AVATAR_COLORS.map((c) => (
      <button
        type="button"
        key={c}
        aria-label={t('fieldsIdentityAvatarColorAriaLabel', { color: c })}
        aria-pressed={values.avatarColor === c}
        onClick={() => onChange('avatarColor', c)}
        className="flex size-[22px] shrink-0 cursor-pointer items-center justify-center border-none bg-transparent p-0 max-md:size-11"
      >
        <span
          className={cn(
            'block size-[22px] rounded-full border-2',
            values.avatarColor === c ? 'border-[var(--ink)]' : 'border-transparent'
          )}
          style={{ background: c }}
        />
      </button>
    ))}
  </div>
);

/** Card 1 — Identity: full name, instrument, level, start date, avatar colour (5 fields). */
export const StudentFieldsIdentity = ({ values, onChange, errors }: StudentSectionProps) => {
  const t = useTranslations('Users');
  const populated = [
    values.fullName,
    values.instrument,
    values.skillLevel,
    values.startDate,
    values.avatarColor,
  ].filter((v) => v && v.trim()).length;

  return (
    <StudentFormCard
      title={t('fieldsIdentityTitle')}
      populated={populated}
      total={5}
      testId="student-card-identity"
    >
      <div className={fieldRowClass}>
        <StudentField label={t('editFormFullNameLabel')} required error={errors?.fullName}>
          <input
            value={values.fullName}
            onChange={(e) => onChange('fullName', e.target.value)}
            placeholder={t('fieldsIdentityFullNamePlaceholder')}
            maxLength={200}
            aria-invalid={Boolean(errors?.fullName)}
            className={cn(requiredInputClass, errors?.fullName && invalidInputClass)}
          />
        </StudentField>
        <StudentField
          label={t('fieldsIdentityInstrumentLabel')}
          hint={t('fieldsIdentityInstrumentHint')}
        >
          <select
            value={values.instrument}
            onChange={(e) => onChange('instrument', e.target.value)}
            className={inputClass}
          >
            {INSTRUMENTS.map((v) => (
              <option key={v} value={v}>
                {INSTRUMENT_KEYS[v] ? t(INSTRUMENT_KEYS[v]) : v}
              </option>
            ))}
          </select>
        </StudentField>
      </div>

      <StudentField
        label={t('fieldsIdentityLevelLabel')}
        isGroup
        required
        error={errors?.skillLevel}
      >
        <StudentSegmented
          columnsClass="grid-cols-2 sm:grid-cols-4"
          value={values.skillLevel}
          onChange={(level) => onChange('skillLevel', level)}
          options={SKILL_LEVELS.map((level) => ({ value: level, label: t(LEVEL_KEYS[level]) }))}
        />
      </StudentField>

      <div className={fieldRowClass}>
        <StudentField label={t('fieldsIdentityStartDateLabel')}>
          <input
            type="date"
            value={values.startDate}
            onChange={(e) => onChange('startDate', e.target.value)}
            className={inputClass}
          />
        </StudentField>
        <StudentField label={t('fieldsIdentityAvatarColorLabel')} isGroup>
          <AvatarColorSelector values={values} onChange={onChange} t={t} />
        </StudentField>
      </div>
    </StudentFormCard>
  );
};
