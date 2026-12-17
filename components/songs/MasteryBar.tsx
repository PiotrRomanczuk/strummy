// Pointer-events/stacking are handled by `.ui-datalist-linkrow` on the row —
// this only needs its own layout.

/** Design v2 rule: ≥ 70% green, ≥ 45% gold, lower red. */
const barColor = (percent: number): string =>
  percent >= 70
    ? 'bg-[var(--success)]'
    : percent >= 45
      ? 'bg-[var(--gold-2)]'
      : 'bg-[var(--danger)]';

export const MasteryBar = ({
  percent,
  /** Bar without the trailing "%" — the mobile row prints that separately, above. */
  barOnly = false,
}: {
  percent: number;
  barOnly?: boolean;
}) => (
  <span className="inline-flex items-center gap-1.5">
    <span
      className={`inline-block h-1 overflow-hidden rounded-full bg-[var(--rule-2)] ${barOnly ? 'w-11' : 'w-10'}`}
    >
      {/* Runtime value: the fill width is the percentage itself. */}
      <span className={`block h-full ${barColor(percent)}`} style={{ width: `${percent}%` }} />
    </span>
    {!barOnly && (
      <span className="font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
        {percent}%
      </span>
    )}
  </span>
);
