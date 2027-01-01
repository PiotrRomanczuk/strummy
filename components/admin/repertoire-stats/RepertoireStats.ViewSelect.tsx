'use client';

import { useRouter } from 'next/navigation';

import { statsHref, type RepertoireView, type StatsParams } from './repertoire-stats.helpers';

type Props = {
  params: StatsParams;
  label: string;
  options: { value: RepertoireView; label: string }[];
};

/** Below md the seven view pills become one list, so the page never scrolls sideways. */
export function RepertoireStatsViewSelect({ params, label, options }: Props) {
  const router = useRouter();
  return (
    <select
      value={params.view}
      aria-label={label}
      onChange={(event) =>
        router.push(statsHref(params, { view: event.target.value as RepertoireView }))
      }
      className="min-h-11 w-full rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 text-[14px] text-[var(--ink)] md:hidden"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
