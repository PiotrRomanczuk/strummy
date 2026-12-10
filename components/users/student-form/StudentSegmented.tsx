'use client';

import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

type Option<V extends string | number> = { value: V; label: string };

type Props<V extends string | number> = {
  options: ReadonlyArray<Option<V>>;
  value: V;
  onChange: (value: V) => void;
  /** Tailwind grid columns, e.g. `grid-cols-2 sm:grid-cols-4`. */
  columnsClass: string;
};

/** Segmented control (level, lesson length) of the student forms. */
export const StudentSegmented = <V extends string | number>({
  options,
  value,
  onChange,
  columnsClass,
}: Props<V>) => (
  <ToggleGroup
    type="single"
    variant="segmented"
    size="segment"
    value={String(value)}
    className={columnsClass}
    onValueChange={(next) => {
      // Radix reports '' when the active item is pressed again; a segment stays chosen.
      const picked = options.find((option) => String(option.value) === next);
      if (picked) onChange(picked.value);
    }}
  >
    {options.map((option) => (
      <ToggleGroupItem key={option.value} value={String(option.value)}>
        {option.label}
      </ToggleGroupItem>
    ))}
  </ToggleGroup>
);
