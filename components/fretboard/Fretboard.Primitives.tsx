import { cn } from '@/lib/utils';

/** Pill-shaped segmented control — the design's mode / accidental / style switch. */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  testId,
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; ariaLabel?: string }[];
  size?: 'sm' | 'md';
  testId: string;
  label?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="inline-flex gap-0.5 rounded-full bg-[var(--rule-2)] p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={cn(
              'ui-fb-seg cursor-pointer rounded-full border-none font-[family-name:var(--sans)]',
              size === 'sm' ? 'px-[9px] py-[3px] text-[11px]' : 'px-3 py-[5px] text-xs',
              active
                ? 'bg-[var(--card)] font-medium text-[var(--ink)] shadow-[var(--shadow-sm)]'
                : 'bg-transparent font-normal text-[var(--ink-3)]'
            )}
            data-testid={`${testId}-${option.value}`}
            data-active={active}
            aria-pressed={active}
            aria-label={option.ariaLabel}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export const Group = ({
  label,
  aside,
  children,
}: {
  label: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) => (
  <div>
    <div className="mb-2 flex items-center justify-between">
      <div className="font-[family-name:var(--mono)] text-[11px] font-medium tracking-[.14em] text-[var(--ink-4)] uppercase">
        {label}
      </div>
      {aside}
    </div>
    {children}
  </div>
);

export const Toggle = ({
  id,
  label,
  hint,
  value,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) => (
  <button
    type="button"
    data-testid={`fb-toggle-${id}`}
    aria-pressed={value}
    onClick={() => onChange(!value)}
    className="flex w-full cursor-pointer items-center justify-between gap-3 border-none bg-transparent py-2 text-left text-[13px] text-[var(--ink-2)]"
  >
    <span>
      {label}
      {hint && <span className="mt-px block text-[11px] text-[var(--ink-4)]">{hint}</span>}
    </span>
    <span
      className={cn(
        'relative h-5 w-9 shrink-0 rounded-full',
        value ? 'bg-[var(--gold)]' : 'bg-[var(--ink-5)]'
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 size-4 rounded-full bg-[var(--on-accent)]',
          value ? 'left-[18px]' : 'left-0.5'
        )}
      />
    </span>
  </button>
);
