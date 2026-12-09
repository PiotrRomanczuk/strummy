'use client';

import { cn } from '@/lib/utils';

type Option<V extends string | number> = { value: V; label: string };

type Props<V extends string | number> = {
  options: ReadonlyArray<Option<V>>;
  value: V;
  onChange: (value: V) => void;
  /** Tailwind grid columns, e.g. `grid-cols-2 sm:grid-cols-4`. */
  columnsClass: string;
};

/** Pressed-button segmented control (level, lesson length) of the student forms. */
export const StudentSegmented = <V extends string | number>({
  options,
  value,
  onChange,
  columnsClass,
}: Props<V>) => (
  <div className={cn('grid gap-1.5', columnsClass)}>
    {options.map((option) => {
      const isOn = option.value === value;
      return (
        <button
          type="button"
          key={option.value}
          aria-pressed={isOn}
          onClick={() => onChange(option.value)}
          className={cn(
            'min-h-9 rounded-lg border px-2 py-1.5 text-xs leading-tight max-md:min-h-11 max-md:text-sm',
            isOn
              ? 'border-[var(--ink)] bg-[var(--ink)] font-medium text-[var(--paper)]'
              : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)]'
          )}
        >
          {option.label}
        </button>
      );
    })}
  </div>
);
