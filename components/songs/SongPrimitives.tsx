import type { ReactNode } from 'react';

export const Card = ({ children }: { children: ReactNode }) => (
  <div className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)]">
    {children}
  </div>
);

export const CardHeader = ({
  eyebrow,
  title,
  action,
}: {
  eyebrow: ReactNode;
  title: ReactNode;
  action?: ReactNode;
}) => (
  <div className="flex items-end justify-between gap-3 px-5 pb-3 pt-5 md:px-6">
    <div className="min-w-0">
      <div className="font-mono text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]">
        {eyebrow}
      </div>
      <div className="mt-0.5 font-serif text-xl font-normal tracking-[-0.01em]">{title}</div>
    </div>
    {action}
  </div>
);

export type StageKey = 'to_learn' | 'started' | 'remembered' | 'with_author' | 'mastered';

// Labels live in messages/*.json under Songs.stage* — this only carries the
// stable key order; render sites resolve text via `stageLabelKey` + `t()`.
export const STAGES: { key: StageKey }[] = [
  { key: 'to_learn' },
  { key: 'started' },
  { key: 'remembered' },
  { key: 'with_author' },
  { key: 'mastered' },
];

export const STAGE_LABEL_KEYS: Record<StageKey, string> = {
  to_learn: 'stageToLearn',
  started: 'stageStarted',
  remembered: 'stageRemembered',
  with_author: 'stagePlayAlong',
  mastered: 'stageMastered',
};

export const stageLabelKey = (key: StageKey): string => STAGE_LABEL_KEYS[key];

// Every stage colour is a token (no hex): the fifth stage used to be a one-off purple.
export const STAGE_COLOR: Record<StageKey, string> = {
  to_learn: 'var(--ink-4)',
  started: 'var(--info)',
  remembered: 'var(--warn)',
  with_author: 'var(--gold-2)',
  mastered: 'var(--success)',
};

const STAGE_BG: Record<StageKey, string> = {
  to_learn: 'bg-[var(--ink-4)]',
  started: 'bg-[var(--info)]',
  remembered: 'bg-[var(--warn)]',
  with_author: 'bg-[var(--gold-2)]',
  mastered: 'bg-[var(--success)]',
};

type StageStepperProps = {
  status: StageKey;
  size?: 'sm' | 'md';
  t: (key: string) => string;
};

/** Five segments, filled up to the stage; the fill takes the stage's colour. */
export const StageStepper = ({ status, size = 'md', t }: StageStepperProps) => {
  const idx = STAGES.findIndex((stg) => stg.key === status);

  return (
    <div className="flex w-full items-center gap-[3px]">
      {STAGES.map((st, i) => (
        <div
          key={st.key}
          title={t(stageLabelKey(st.key))}
          className={`flex-1 rounded-sm ${size === 'sm' ? 'h-1.5' : 'h-2'} ${
            i <= idx ? STAGE_BG[status] : 'bg-[var(--rule)]'
          }`}
        />
      ))}
    </div>
  );
};
