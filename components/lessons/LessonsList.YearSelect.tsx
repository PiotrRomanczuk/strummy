'use client';

import { useRouter } from 'next/navigation';

type Option = { value: string; label: string; href: string };

/** The filter row's year `<select>` — each option is a URL, so it navigates. */
export function LessonsYearSelect({
  value,
  options,
  label,
}: {
  value: string;
  options: Option[];
  label: string;
}) {
  const router = useRouter();
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => {
        const next = options.find((o) => o.value === event.target.value);
        if (next) router.push(next.href);
      }}
      className="h-[34px] min-w-[120px] cursor-pointer rounded-lg border border-[var(--rule)] bg-[var(--card)] px-2.5 text-[13px] text-[var(--ink-2)] focus-visible:outline-2 focus-visible:outline-[var(--gold)]"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
