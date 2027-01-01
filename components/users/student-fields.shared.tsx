'use client';

import { useId, type ReactNode } from 'react';

import type { BillingCycle, LessonDayNumber, SkillLevel } from '@/schemas/StudentIntakeSchema';

/** camelCase form model shared by the create + edit student forms. */
export type StudentFormValues = {
  fullName: string;
  instrument: string;
  skillLevel: SkillLevel;
  startDate: string;
  avatarColor: string;
  studentEmail: string;
  phone: string;
  parentName: string;
  parentEmail: string;
  /** ISO 8601 weekday, 1 = Monday … 7 = Sunday. */
  lessonDay: LessonDayNumber;
  /** 24h HH:MM from the time input; '' when unset. */
  lessonTime: string;
  lessonDuration: number;
  /** Kept as string for the controlled input; parsed to a number at submit. */
  lessonRate: string;
  billingCycle: BillingCycle;
  goals: string;
};

export type SetStudentField = <K extends keyof StudentFormValues>(
  key: K,
  value: StudentFormValues[K]
) => void;

export type StudentFieldErrors = Partial<Record<keyof StudentFormValues, string>>;

export type StudentSectionProps = {
  values: StudentFormValues;
  onChange: SetStudentField;
  errors?: StudentFieldErrors;
};

/** Claude Design `FIELD_STYLE_F`. */
export const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: '9px 12px',
  border: '1px solid var(--rule)',
  borderRadius: 8,
  background: 'var(--card)',
  fontFamily: 'var(--sans)',
  fontSize: 13,
  color: 'var(--ink)',
  boxSizing: 'border-box',
  outline: 'none',
};

export const monoInputStyle: React.CSSProperties = {
  ...inputStyle,
  fontFamily: 'var(--mono)',
};

export const requiredInputStyle: React.CSSProperties = {
  ...inputStyle,
  background: 'var(--gold-tint)',
  borderColor: 'var(--gold-dim)',
};

/**
 * Segmented-control button. `minWidth: 0` + ellipsis let the three level
 * buttons shrink inside a third of the row — without it "Intermediate" forced
 * the group wider than its grid cell and "Advanced" slid under the Start date
 * input (audit bug B1).
 */
export const segmentBtnStyle = (active: boolean): React.CSSProperties => ({
  flex: 1,
  minWidth: 0,
  padding: '8px 4px',
  border: '1px solid var(--rule)',
  borderRadius: 8,
  background: active ? 'var(--ink)' : 'var(--card)',
  color: active ? 'var(--paper)' : 'var(--ink-3)',
  fontSize: 11,
  fontWeight: active ? 500 : 400,
  cursor: 'pointer',
  textTransform: 'capitalize',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
});

type FieldProps = {
  label: string;
  /**
   * The child is a set of controls (segmented buttons, swatches, checkboxes),
   * not one field: name it as a group instead of wrapping it in a <label>,
   * which would hand every click on the caption to the first button.
   */
  isGroup?: boolean;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
};

const CAPTION =
  'mb-1.5 flex items-center gap-1 text-[11px] font-medium uppercase tracking-[.12em] text-[var(--ink-3)]';

/**
 * Claude Design `FieldF`: sans uppercase label, gold required star, italic hint
 * below. The caption is a real <label> around a single control, or names the
 * group (#3743: date, time and select fields had no accessible name).
 */
export const StudentField = ({ label, isGroup, required, hint, error, children }: FieldProps) => {
  const captionId = useId();
  const caption = (
    <span className={CAPTION} id={captionId}>
      {label}
      {required && (
        <span aria-hidden="true" className="text-[var(--gold-2)]">
          *
        </span>
      )}
    </span>
  );
  return (
    <div className="min-w-0">
      {isGroup ? (
        <div role="group" aria-labelledby={captionId}>
          {caption}
          {children}
        </div>
      ) : (
        <label className="block">
          {caption}
          {children}
        </label>
      )}
      {hint && <div className="mt-1 text-[11px] italic text-[var(--ink-4)]">{hint}</div>}
      {error && (
        <div className="mt-1 font-[family-name:var(--mono)] text-[11px] text-[var(--danger)]">
          {error}
        </div>
      )}
    </div>
  );
};
