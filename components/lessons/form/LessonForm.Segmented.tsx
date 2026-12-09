'use client';

import { cn } from '@/lib/utils';

type Option<T extends string | number> = {
  value: T;
  label: string;
  testId?: string;
};

type Props<T extends string | number> = {
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
  /** `id` of the element that labels the group. */
  labelledBy: string;
  disabled?: boolean;
};

/** A row of equal buttons where exactly one is on (format, duration, repeat, status). */
export const LessonFormSegmented = <T extends string | number>({
  options,
  value,
  onChange,
  labelledBy,
  disabled = false,
}: Props<T>) => (
  <div role="group" aria-labelledby={labelledBy} className="flex gap-1.5">
    {options.map((opt) => {
      const isActive = value === opt.value;
      return (
        <button
          key={opt.value}
          type="button"
          aria-pressed={isActive}
          disabled={disabled}
          data-testid={opt.testId}
          onClick={() => onChange(opt.value)}
          className={cn(
            'flex-1 rounded-lg border px-2 py-2 text-center text-xs transition-colors disabled:cursor-wait disabled:opacity-60 max-md:min-h-11 max-md:text-sm',
            isActive
              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
              : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:bg-[var(--rule-2)]'
          )}
        >
          {opt.label}
        </button>
      );
    })}
  </div>
);
