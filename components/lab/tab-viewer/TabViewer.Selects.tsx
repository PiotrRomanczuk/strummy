'use client';

import { ChevronDownIcon } from 'lucide-react';

import { cn } from '@/lib/utils';

const SELECT =
  'h-11 w-full appearance-none rounded-lg border border-input bg-background pl-3 pr-8 text-sm outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:opacity-50 dark:bg-input/30 md:h-9';

type Props<T extends number> = {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: number) => void;
  /** Text of an option; defaults to the value itself. */
  format?: (option: T) => string;
  className?: string;
};

/** A labelled native select over numeric options (speed, zoom, track index); the label sits above on a phone. */
export function LabeledSelect<T extends number>({
  label,
  value,
  options,
  onChange,
  format,
  className,
}: Props<T>) {
  return (
    <label
      className={cn(
        'flex min-w-0 flex-col gap-0.5 text-xs text-muted-foreground md:flex-row md:items-center md:gap-2 md:text-sm md:text-foreground',
        className
      )}
    >
      <span className="truncate">{label}</span>
      <span className="relative block min-w-0 md:w-auto">
        <select
          className={SELECT}
          value={value}
          onChange={(event) => onChange(Number(event.target.value))}
        >
          {options.map((option) => (
            <option key={option} value={option}>
              {format ? format(option) : option}
            </option>
          ))}
        </select>
        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 opacity-50" />
      </span>
    </label>
  );
}
