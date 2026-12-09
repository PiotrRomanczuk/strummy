'use client';

import { useTranslations } from 'next-intl';

import { FieldMessage } from '@/components/ui/label';
import { LEVEL_LABEL_KEYS } from '@/components/shared/level-label.helpers';
import { LYRICS_MAX_LENGTH } from '@/schemas/CommonSchema';

import type { UltimateGuitarDraft } from './ultimate-guitar.types';

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline gap-3 py-0.5">
    <span className="min-w-[92px] font-mono text-[11px] tracking-[0.12em] text-muted-foreground uppercase">
      {label}
    </span>
    <span className="text-[13px] [overflow-wrap:anywhere]">{value}</span>
  </div>
);

/** Shows exactly what a parse recognised, so nothing is applied unseen. */
export const SongFormUltimateGuitarImportSummary = ({ draft }: { draft: UltimateGuitarDraft }) => {
  const t = useTranslations('Songs');
  // A chord sheet fills lyrics_with_chords, a tabs page fills tab_notation.
  const isTabPage = draft.pageType === 'tab';
  const body = (isTabPage ? draft.tabNotation : draft.lyricsWithChords) ?? '';
  const tabLines = body ? body.split('\n').length : 0;
  // Surfaced here rather than at save time: applying an over-long tab used to
  // succeed silently and then fail validation on submit, after the paste box
  // had already been cleared.
  const isTabOverLimit = body.length > LYRICS_MAX_LENGTH;

  return (
    <div className="mt-3">
      <div className="mb-1.5 font-mono text-[11px] tracking-[0.12em] text-gold-ink uppercase">
        {t('ugImportFoundHeading')}
      </div>
      {draft.title && <Row label={t('formLabelTitle')} value={draft.title} />}
      {draft.author && <Row label={t('formLabelAuthor')} value={draft.author} />}
      {draft.level && (
        <Row label={t('formLabelDifficulty')} value={t(LEVEL_LABEL_KEYS[draft.level])} />
      )}
      {draft.key && <Row label={t('formLabelKey')} value={draft.key} />}
      {draft.capoFret !== undefined && (
        <Row
          label={t('formLabelCapoFret')}
          value={draft.capoFret === 0 ? t('ugImportCapoNone') : String(draft.capoFret)}
        />
      )}
      {draft.chords.length > 0 && (
        <Row label={t('ugImportFieldChords')} value={draft.chords.join('  ')} />
      )}
      {tabLines > 0 && (
        <Row
          label={t(isTabPage ? 'ugImportFieldTablature' : 'ugImportFieldTab')}
          value={t('ugImportTabLines', { count: tabLines })}
        />
      )}
      {isTabPage && (
        <p className="mt-2 text-xs leading-normal text-muted-foreground">
          {t('ugImportTabPageNote')}
        </p>
      )}
      {isTabOverLimit && (
        <FieldMessage tone="error" role="alert" className="mt-2 leading-normal">
          {t('ugImportTabTooLong', { max: LYRICS_MAX_LENGTH.toLocaleString() })}
        </FieldMessage>
      )}
      {draft.ultimateGuitarLink && (
        <Row label={t('formLabelUltimateGuitar')} value={draft.ultimateGuitarLink} />
      )}
    </div>
  );
};
