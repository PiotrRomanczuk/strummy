'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

import { SongFormUltimateGuitarImportSummary } from './SongForm.UltimateGuitarImport.Summary';
import { isEmptyDraft, parseUltimateGuitarPaste } from './ultimate-guitar.helpers';
import type { UltimateGuitarDraft } from './ultimate-guitar.types';

type Props = { onApply: (draft: UltimateGuitarDraft) => void };

/** Paste an Ultimate Guitar page, see what was recognised, then fill the form.
 * Parsing is local — UG blocks scraping, so the page text is the input. */
export const SongFormUltimateGuitarImport = ({ onApply }: Props) => {
  const t = useTranslations('Songs');
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState<UltimateGuitarDraft | null>(null);

  const reset = () => {
    setText('');
    setDraft(null);
  };

  const apply = () => {
    if (draft) onApply(draft);
    reset();
    setIsOpen(false);
  };

  const nothingFound = draft !== null && isEmptyDraft(draft);

  // Design v2: a card inside section IV that unfolds ("Rozwiń +" / "Zwiń −").
  return (
    <div className="mb-4 rounded-lg border border-border bg-card p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium">{t('ugImportHeading')}</div>
          <div className="text-xs text-muted-foreground">{t('ugImportSubtitle')}</div>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="ui-tap-row"
          aria-expanded={isOpen}
          aria-label={t('ugImportHeading')}
          onClick={() => setIsOpen((open) => !open)}
        >
          {isOpen ? t('ugImportCollapse') : t('ugImportExpand')}
        </Button>
      </div>
      {isOpen && (
        <>
          <Textarea
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setDraft(null);
            }}
            placeholder={t('ugImportPlaceholder')}
            className="mt-2.5 min-h-[120px] resize-y font-mono text-xs"
            aria-label={t('ugImportPasteAria')}
          />
          {nothingFound && (
            <div className="mt-2 text-xs text-muted-foreground">{t('ugImportNothingFound')}</div>
          )}
          {draft && !nothingFound && <SongFormUltimateGuitarImportSummary draft={draft} />}
          <div className="mt-3 flex flex-wrap gap-2">
            {!draft && (
              <Button
                type="button"
                size="sm"
                disabled={text.trim().length === 0}
                onClick={() => setDraft(parseUltimateGuitarPaste(text))}
              >
                {t('ugImportParseButton')}
              </Button>
            )}
            {draft && !nothingFound && (
              <Button type="button" size="sm" variant="secondary" onClick={apply}>
                {t('ugImportApplyButton')}
              </Button>
            )}
            {text.length > 0 && (
              <Button type="button" size="sm" variant="ghost" onClick={reset}>
                {t('ugImportDiscardButton')}
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
};
