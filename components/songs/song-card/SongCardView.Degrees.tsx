'use client';

import { useTranslations } from 'next-intl';

import { groupClass, optionClass } from './SongCardView.Tempo';

type Props = {
  isShowing: boolean;
  onToggle: (isShowing: boolean) => void;
};

/** The student's switch for the chord degrees (I–IV–V) under the bars and the part's loop (#2421). */
export const SongCardDegreesToggle = ({ isShowing, onToggle }: Props) => {
  const t = useTranslations('SongCard');
  return (
    <span className="flex items-center gap-2">
      <span className={groupClass}>
        <button
          type="button"
          aria-pressed={isShowing}
          className={optionClass(isShowing)}
          onClick={() => onToggle(!isShowing)}
        >
          {t('degreesToggle')}
        </button>
      </span>
      {isShowing && <span className="text-[12px] text-[var(--ink-4)]">{t('degreesHint')}</span>}
    </span>
  );
};
