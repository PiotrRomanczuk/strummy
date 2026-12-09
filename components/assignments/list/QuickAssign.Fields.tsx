'use client';

import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FormAvatar } from '@/components/shared/FormAvatar';
import type { StudentOption } from '@/lib/services/lesson-form-data';

/** Shared class of the card's native inputs and selects (Tailwind, theme tokens). */
export const QA_INPUT =
  'w-full rounded-md border border-[var(--rule)] bg-[var(--paper)] px-2.5 py-2 text-sm text-[var(--ink)] max-md:min-h-11';

/** Mono micro-label used throughout the Quick assign card. */
export const QaField = ({
  label,
  htmlFor,
  children,
}: {
  label: string;
  htmlFor?: string;
  children: ReactNode;
}) => (
  <div>
    <label
      htmlFor={htmlFor}
      className="mb-1.5 block font-[family-name:var(--mono)] text-[11px] tracking-[.12em] text-[var(--ink-4)] uppercase"
    >
      {label}
    </label>
    {children}
  </div>
);

/** Chosen students as removable chips, plus a dashed "+ Add" picker. */
export const QaStudents = ({
  students,
  selectedIds,
  addLabel,
  onAdd,
  onRemove,
}: {
  students: StudentOption[];
  selectedIds: string[];
  addLabel: string;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
}) => {
  const t = useTranslations('Assignments');
  return (
    <div className="flex flex-wrap gap-1.5">
      {students
        .filter((s) => selectedIds.includes(s.id))
        .map((s) => (
          <span
            key={s.id}
            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--rule)] bg-[var(--paper)] py-1 pr-2.5 pl-1 text-xs"
          >
            <FormAvatar name={s.name} email={s.email} color={s.color} size={18} />
            {(s.name ?? s.email ?? '').split(/\s+/)[0]}
            <button
              type="button"
              aria-label={t('quickAssignRemove', { name: s.name ?? s.email ?? '' })}
              onClick={() => onRemove(s.id)}
              className="grid cursor-pointer place-items-center text-[var(--ink-4)] max-md:size-6"
            >
              <X size={10} aria-hidden="true" />
            </button>
          </span>
        ))}
      <label className="relative cursor-pointer rounded-full border border-dashed border-[var(--rule)] px-2.5 py-1 text-xs text-[var(--ink-4)] max-md:py-2.5">
        {addLabel}
        <select
          id="quick-assign-student"
          aria-label={addLabel}
          data-testid="quick-assign-add-student"
          value=""
          onChange={(e) => e.target.value && onAdd(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          <option value="" />
          {students
            .filter((s) => !selectedIds.includes(s.id))
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name ?? s.email}
              </option>
            ))}
        </select>
      </label>
    </div>
  );
};
