import { getTranslations } from 'next-intl/server';

import { SAMPLE_STUDENTS } from './landing.data';
import { SampleAvatar } from './Landing.primitives';

// Hidden below 861px: they would cover the mock on a narrow screen.
const FLOAT =
  'absolute z-[2] hidden items-center border border-[var(--rule)] bg-[var(--card)] shadow-lg min-[861px]:flex';

/** Floating "next lesson" chord card, bottom-left of the hero shot. */
export const HeroFloatChord = async () => {
  const t = await getTranslations('Landing.heroFloats');

  return (
    <div className={`${FLOAT} -bottom-11 -left-10 gap-3.5 rounded-xl px-4 py-3`}>
      <span className="grid h-[52px] w-11 place-items-center rounded-lg border border-[var(--rule)] font-[family-name:var(--serif)] text-3xl text-[var(--ink-2)]">
        G
      </span>
      <div className="text-[11px] text-[var(--ink-3)]">
        <div className="font-[family-name:var(--mono)] uppercase tracking-[.14em] text-[var(--ink-4)]">
          {t('chordCardMeta')}
        </div>
        <div className="font-[family-name:var(--serif)] text-base italic text-[var(--ink)]">
          Blackbird
        </div>
        <div>{t('chordCardTag')}</div>
      </div>
    </div>
  );
};

/** Floating activity pill, top-right of the hero shot. */
export const HeroFloatActivity = async () => {
  const t = await getTranslations('Landing.heroFloats');

  return (
    <div className={`${FLOAT} -top-5 -right-6 gap-2.5 rounded-full py-[7px] pr-3.5 pl-[7px]`}>
      <SampleAvatar s={SAMPLE_STUDENTS[4]} size={24} />
      <div className="text-xs">
        <span className="font-medium">Maya</span>{' '}
        <span className="font-medium text-[var(--success)]">{t('masteredLabel')}</span>{' '}
        <span className="font-[family-name:var(--serif)] italic">Classical Gas</span>
      </div>
      <span className="font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">22m</span>
    </div>
  );
};
