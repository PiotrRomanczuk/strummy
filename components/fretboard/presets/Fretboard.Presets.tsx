'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { FretboardPreset } from '@/app/actions/fretboard-presets';
import { Button } from '@/components/ui/button';

import { FretboardPresetsAlert } from './Fretboard.Presets.Alert';
import { FretboardPresetsChips } from './Fretboard.Presets.Chips';
import { FretboardPresetsDelete } from './Fretboard.Presets.Delete';
import { FretboardPresetsForm } from './Fretboard.Presets.Form';
import { DEFAULT_STATE, parseStateFromSearch } from '../fretboard.helpers';
import { parseViewFromSearch } from '../fretboard-view.helpers';
import type { FretboardExplorerApi } from '../useFretboardExplorer';
import { useFretboardPresets } from './useFretboardPresets';

/**
 * Moves the explorer to a saved view in place: no navigation, no reload. What the query leaves
 * out is a default, as in a link — never what the board happens to show now.
 */
const applyPreset = (fb: FretboardExplorerApi, query: string) => {
  const next = parseStateFromSearch(query, DEFAULT_STATE);
  const view = parseViewFromSearch(query);
  fb.setShowIntervals(view.showIntervals);
  fb.setHideNonScale(view.hideNonScale);
  fb.setHighlightRoot(view.highlightRoot);
  fb.setUseFlats(view.flats);
  fb.setNaming(view.naming);
  // Before setCaged: turning the focus on may pick a shape; the preset's wins.
  fb.setPositionOnly(view.positionOnly);
  fb.setKey(next.key);
  fb.setMode(next.mode);
  fb.setScaleKey(next.scaleKey);
  fb.setChordKey(next.chordKey);
  fb.setCaged(next.caged);
  fb.setStyle(next.style);
};

/**
 * Design v2 1b/1f (dashboard only): the saved-preset row under the page title
 * with "Save preset" at its end, the name form, a retry bar for every failed
 * action and a confirmation before a preset is deleted. A preset stores the
 * shareable query string.
 */
export const FretboardPresets = ({ fb }: { fb: FretboardExplorerApi }) => {
  const t = useTranslations('Fretboard.presets');
  const { query } = fb;
  const api = useFretboardPresets(query);
  const [isNaming, setIsNaming] = useState(false);
  const [name, setName] = useState('');
  const [toDelete, setToDelete] = useState<FretboardPreset | null>(null);
  const { failure } = api;

  const save = async () => {
    if (!(await api.save(name))) return;
    setIsNaming(false);
    setName('');
  };

  return (
    <div className="flex basis-full flex-wrap items-center gap-2" data-testid="fb-presets-row">
      <span className="font-[family-name:var(--mono)] text-[11px] tracking-[.12em] text-[var(--ink-4)] uppercase">
        {t('label')}
      </span>
      <FretboardPresetsChips
        presets={api.presets}
        activeQuery={query}
        onOpen={(p) => applyPreset(fb, p.query)}
        onAskDelete={setToDelete}
      />
      {!api.isLoading && failure !== 'list' && api.presets.length === 0 && (
        <p data-testid="fb-presets-empty" className="m-0 text-[12px] text-[var(--ink-3)]">
          {t('empty')}
        </p>
      )}
      <Button
        type="button"
        variant="secondary"
        size="sm"
        data-testid="fb-save-preset"
        className="ml-auto"
        aria-expanded={isNaming}
        onClick={() => setIsNaming(true)}
      >
        {t('save')}
      </Button>
      {isNaming && (
        <FretboardPresetsForm
          name={name}
          isPending={api.isPending}
          onChange={setName}
          onSubmit={save}
          onCancel={() => setIsNaming(false)}
        />
      )}
      {failure && (
        <FretboardPresetsAlert
          failure={failure}
          onRetry={failure === 'save' ? save : api.retry}
          onDismiss={api.dismiss}
        />
      )}
      <FretboardPresetsDelete
        name={toDelete?.name ?? null}
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) api.remove(toDelete);
          setToDelete(null);
        }}
      />
    </div>
  );
};
