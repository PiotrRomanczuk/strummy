import { cn } from '@/lib/utils';

import { ringTone, type RingTone } from './quiz-history.helpers';

const RADIUS = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

const TONE_STROKE: Record<RingTone, string> = {
  success: 'stroke-[var(--success)]',
  gold: 'stroke-[var(--gold-2)]',
  danger: 'stroke-[var(--danger)]',
};

/** Accuracy ring: coloured arc (green / gold / red by threshold) on a rule track, chord name below. */
export function QuizHistoryRing({ name, pct }: { name: string; pct: number }) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <svg width={64} height={64} viewBox="0 0 64 64" role="img" aria-label={`${name} ${pct}%`}>
        <circle
          cx={32}
          cy={32}
          r={RADIUS}
          fill="none"
          strokeWidth={5}
          className="stroke-[var(--rule-2)]"
        />
        {pct > 0 && (
          <circle
            cx={32}
            cy={32}
            r={RADIUS}
            fill="none"
            strokeWidth={5}
            strokeLinecap="round"
            strokeDasharray={`${(pct / 100) * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            transform="rotate(-90 32 32)"
            className={cn(TONE_STROKE[ringTone(pct)])}
          />
        )}
        <text
          x={32}
          y={36}
          textAnchor="middle"
          fontSize={12}
          className="fill-[var(--ink)] font-mono"
        >
          {pct}%
        </text>
      </svg>
      <span className="font-serif text-sm font-semibold">{name}</span>
    </div>
  );
}
