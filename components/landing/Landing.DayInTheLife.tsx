import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';
import { Display, LandingContainer, SectionKicker } from './Landing.primitives';
import { LandingReveal } from './Landing.Reveal';
import { LandingInView } from './motion/LandingInView';

const ROWS = [0, 1, 2, 3, 4] as const;

// Faint diagonal staves mark the "before" card.
const STAVES =
  'bg-[repeating-linear-gradient(-45deg,transparent_0_9px,var(--rule-2)_9px_10px)] bg-[var(--paper)]';

// Each row follows the one above it, so the day reads top to bottom. The global reduced-motion
// rule zeroes durations but not delays, hence `motion-reduce:delay-0`.
const ROW_DELAY = [
  'delay-[200ms] motion-reduce:delay-0',
  'delay-[550ms] motion-reduce:delay-0',
  'delay-[900ms] motion-reduce:delay-0',
  'delay-[1250ms] motion-reduce:delay-0',
  'delay-[1600ms] motion-reduce:delay-0',
];

// "Before": a thin line strikes the row through (drawn as a background, so it wraps with the text).
const STRUCK = cn(
  'box-decoration-clone bg-[linear-gradient(var(--danger),var(--danger))] bg-[length:0%_1px] bg-[position:0_58%] bg-no-repeat',
  'transition-[background-size,color] duration-500',
  'group-data-[inview=true]/inview:bg-[length:100%_1px] group-data-[inview=true]/inview:text-[var(--ink-4)]'
);

/** "After": a check mark that draws itself. */
const DrawnCheck = ({ delay }: { delay: string }) => (
  <svg viewBox="0 0 16 16" aria-hidden className="mt-0.5 size-4 text-[var(--success)]">
    <path
      d="M3 8.5l3.2 3.2L13 4.8"
      pathLength={1}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn(
        '[stroke-dasharray:1] [stroke-dashoffset:1] transition-[stroke-dashoffset] duration-500',
        'group-data-[inview=true]/inview:[stroke-dashoffset:0]',
        delay
      )}
    />
  </svg>
);

type Tone = 'before' | 'after';

/** The five rows of one card, with the time rail that draws itself downwards. */
const TimelineRows = async ({ tone }: { tone: Tone }) => {
  const t = await getTranslations('Landing.dayInTheLife');
  const isBefore = tone === 'before';

  return (
    <ol className="relative m-0 list-none p-0">
      <span
        aria-hidden
        className={cn(
          'absolute top-0 left-[48px] h-full w-px origin-top scale-y-0 bg-[var(--rule-2)]',
          'transition-transform duration-[1200ms] ease-out group-data-[inview=true]/inview:scale-y-100'
        )}
      />
      {ROWS.map((i) => (
        <li
          key={i}
          className={cn(
            'grid gap-3 border-t border-[var(--rule)] py-3 text-sm leading-normal',
            isBefore ? 'grid-cols-[56px_minmax(0,1fr)]' : 'grid-cols-[56px_minmax(0,1fr)_16px]'
          )}
        >
          <b className="font-[family-name:var(--mono)] text-xs font-medium text-[var(--ink-4)]">
            {t(`time${i}`)}
          </b>
          <span className="text-pretty text-[var(--ink-2)]">
            <span className={cn(isBefore && STRUCK, isBefore && ROW_DELAY[i])}>
              {t(`${tone}${i}`)}
            </span>
          </span>
          {isBefore ? null : <DrawnCheck delay={ROW_DELAY[i]} />}
        </li>
      ))}
    </ol>
  );
};

const TimelineCard = async ({ tone }: { tone: Tone }) => {
  const t = await getTranslations('Landing.dayInTheLife');
  const isBefore = tone === 'before';

  return (
    <LandingInView
      className={cn(
        'h-full rounded-[14px] border border-[var(--rule)] p-6 min-[861px]:p-8',
        isBefore ? STAVES : 'bg-[var(--card)]'
      )}
    >
      <div
        className={cn(
          'font-[family-name:var(--mono)] text-[11px] uppercase tracking-[.18em]',
          isBefore ? 'text-[var(--danger)]' : 'text-[var(--success)]'
        )}
      >
        {t(`${tone}Label`)}
      </div>
      <h3 className="mt-2 mb-5 font-[family-name:var(--serif)] text-2xl font-normal tracking-[-0.02em]">
        {t(`${tone}Headline`)}
      </h3>
      <TimelineRows tone={tone} />
    </LandingInView>
  );
};

/** Problem → solution: the same Thursday, before and after Strummy. */
export const DayInTheLife = async () => {
  const t = await getTranslations('Landing.dayInTheLife');

  return (
    <div id="for-teachers" className="scroll-mt-20 bg-[var(--ivory)] py-16 min-[861px]:py-24">
      <LandingContainer>
        <LandingReveal>
          <div className="mb-10 max-w-[760px]">
            <SectionKicker>{t('kicker')}</SectionKicker>
            <Display className="mb-4">
              {t('headlinePrefix')}
              <em className="text-[var(--gold-2)]">{t('headlineEmphasis')}</em>
              {t('headlineSuffix')}
            </Display>
            <p className="m-0 max-w-[640px] text-base leading-relaxed text-[var(--ink-3)]">
              {t('subheadline')}
            </p>
          </div>
        </LandingReveal>

        <div className="grid gap-5 min-[861px]:grid-cols-2">
          <LandingReveal>
            <TimelineCard tone="before" />
          </LandingReveal>
          <LandingReveal delay={0.12}>
            <TimelineCard tone="after" />
          </LandingReveal>
        </div>
      </LandingContainer>
    </div>
  );
};
