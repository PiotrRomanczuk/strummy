'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import {
  SONG_FORM_SECTIONS,
  formatSongFormCount,
  type SongFormSectionId,
} from './song-form-sections.helpers';

type Props = {
  id: SongFormSectionId;
  populated: number;
  children: ReactNode;
};

/** One of the four blocks inside the form card: numeral, name, `x / y` tag, then the fields. */
export const SongFormSection = ({ id, populated, children }: Props) => {
  const t = useTranslations('Songs');
  const index = SONG_FORM_SECTIONS.findIndex((s) => s.id === id);
  const section = SONG_FORM_SECTIONS[index];
  const isComplete = populated === section.total;

  return (
    <section
      className={`ui-form-section ${index > 0 ? 'md:mt-5 md:border-t md:border-border md:pt-5' : ''}`}
      aria-labelledby={`song-section-${id}`}
    >
      <div className="ui-form-section-head mb-3.5 flex max-md:hidden items-center justify-between gap-3">
        <h2
          id={`song-section-${id}`}
          className="flex items-baseline gap-2 text-[15px] font-semibold"
        >
          <span className="font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            {section.numeral}
          </span>
          {t(section.titleKey)}
        </h2>
        <span
          data-testid={`song-section-count-${id}`}
          className={`rounded-[5px] bg-[var(--rule-2)] px-1.5 py-0.5 font-mono text-[10.5px] tracking-[0.06em] uppercase ${
            isComplete ? 'text-success' : 'text-muted-foreground'
          }`}
        >
          {formatSongFormCount(populated, section.total)}
        </span>
      </div>
      <div className="ui-form-section-body">{children}</div>
    </section>
  );
};
