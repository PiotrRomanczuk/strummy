'use client';

import { useTranslations } from 'next-intl';

import {
  SONG_FORM_SECTIONS,
  formatSongFormCount,
  type SongFormCounts,
} from './song-form-sections.helpers';

/** "Ukończenie": one row per section, fed by the same counts as the section tags. */
export const SongFormCompletionTracker = ({ counts }: { counts: SongFormCounts }) => {
  const t = useTranslations('Songs');

  return (
    <div className="mt-4 border-t border-border pt-4">
      <div className="mb-2 font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
        {t('formCompletionTitle')}
      </div>
      <ul>
        {SONG_FORM_SECTIONS.map((s) => (
          <li key={s.id} className="flex justify-between py-1 text-[13px]">
            <span>{t(s.titleKey)}</span>
            <span
              data-testid={`song-completion-${s.id}`}
              className={`font-mono ${counts[s.id] === s.total ? 'text-success' : 'text-muted-foreground'}`}
            >
              {formatSongFormCount(counts[s.id], s.total)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};
