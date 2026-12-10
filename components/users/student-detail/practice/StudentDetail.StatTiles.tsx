type TileTone = 'neutral' | 'gold' | 'success' | 'danger';

export type StatTileData = {
  label: string;
  value: string;
  unit: string;
  tone: TileTone;
};

const TONE_CLASS: Record<TileTone, string> = {
  neutral: 'text-[var(--ink)]',
  gold: 'text-[var(--ink)]',
  success: 'text-[var(--ink)]',
  danger: 'text-[var(--danger)]',
};

/** Design v2 1a `kpi` row: mono eyebrow, 32px serif value, small unit. 2 columns on a phone. */
export const StudentStatTiles = ({ tiles }: { tiles: StatTileData[] }) => (
  <div data-testid="student-stat-tiles" className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
    {tiles.map((s) => {
      const isDanger = s.tone === 'danger';
      return (
        <div
          key={s.label}
          className={
            isDanger
              ? 'min-w-0 rounded-xl border border-[color-mix(in_srgb,var(--danger)_25%,var(--card))] bg-[color-mix(in_srgb,var(--danger)_10%,var(--card))] p-3.5 md:px-[18px] md:py-4'
              : 'min-w-0 rounded-xl border border-[var(--rule)] bg-[var(--card)] p-3.5 md:px-[18px] md:py-4'
          }
        >
          <div
            className={`mb-2.5 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.1em] ${
              isDanger ? 'text-[var(--danger)]' : 'text-[var(--ink-4)]'
            }`}
          >
            {s.label}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5">
            <span
              className={`font-[family-name:var(--serif)] text-[28px] font-medium tracking-[-0.02em] md:text-[32px] ${TONE_CLASS[s.tone]}`}
            >
              {s.value}
            </span>
            <span
              className={`text-[13px] ${isDanger ? 'text-[var(--danger)]' : 'text-[var(--ink-4)]'}`}
            >
              {s.unit}
            </span>
          </div>
        </div>
      );
    })}
  </div>
);
