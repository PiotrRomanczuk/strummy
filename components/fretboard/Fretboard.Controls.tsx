import Link from 'next/link';

import { Sparkles } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { FretboardPlayback } from './Fretboard.Playback';
import { Group, Segmented, Toggle } from './Fretboard.Primitives';
import { CagedSelector } from './Fretboard.CagedSelector';
import { ChordSelector, KeyGrid, ScaleSelector } from './Fretboard.Selectors';
import type { FretMode } from './fretboard.helpers';
import type { FretboardExplorerApi } from './useFretboardExplorer';

const RailHeading = () => {
  const t = useTranslations('Fretboard');
  return (
    <div>
      <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
        {t('railEyebrow')}
      </div>
      <h2 className="mt-1 mb-0.5 font-[family-name:var(--serif)] text-2xl leading-[1.05] font-medium tracking-[-0.02em]">
        {t('railTitle')}
      </h2>
      <div className="font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]">
        {t('tuning')}
      </div>
    </div>
  );
};

export const DisplayToggles = ({ fb }: { fb: FretboardExplorerApi }) => {
  const t = useTranslations('Fretboard');
  return (
    <>
      <Toggle
        id="intervals"
        label={t('display.intervals')}
        hint={t('display.intervalsHint')}
        value={fb.showIntervals}
        onChange={fb.setShowIntervals}
      />
      <Toggle
        id="naming-h"
        label={t('display.namingH')}
        hint={t('display.namingHHint')}
        value={fb.naming === 'pl'}
        onChange={(value) => fb.setNaming(value ? 'pl' : 'en')}
      />
      <Toggle
        id="hide-nonscale"
        label={t('display.hideNonScale')}
        value={fb.hideNonScale}
        onChange={fb.setHideNonScale}
      />
      <Toggle
        id="position-only"
        label={t('display.positionOnly')}
        hint={t('display.positionOnlyHint')}
        value={fb.positionOnly}
        onChange={fb.setPositionOnly}
      />
      <Toggle
        id="highlight-root"
        label={t('display.highlightRoot')}
        value={fb.highlightRoot}
        onChange={fb.setHighlightRoot}
      />
    </>
  );
};

const MODE_VALUES: FretMode[] = ['scale', 'chord', 'off'];

/** Left rail: what the board shows, how it is drawn, and how it plays back. */
export const FretboardControls = ({ fb }: { fb: FretboardExplorerApi }) => {
  const t = useTranslations('Fretboard');
  const modes = MODE_VALUES.map((value) => ({ value, label: t(`mode.${value}`) }));

  return (
    <aside data-testid="fb-controls" className="flex min-w-0 flex-col gap-[18px]">
      <RailHeading />

      <Group label={t('mode.label')}>
        <Segmented
          testId="fb-mode"
          label={t('mode.group')}
          value={fb.mode}
          onChange={fb.setMode}
          options={modes}
        />
      </Group>

      <KeyGrid
        fbKey={fb.key}
        setKey={fb.setKey}
        useFlats={fb.useFlats}
        setUseFlats={fb.setUseFlats}
        keyName={fb.keyName}
      />

      {fb.mode === 'scale' && <ScaleSelector value={fb.scaleKey} onChange={fb.setScaleKey} />}
      {fb.mode === 'chord' && (
        <ChordSelector
          fbKey={fb.key}
          value={fb.chordKey}
          onChange={fb.setChordKey}
          rootName={fb.noteName(fb.key)}
        />
      )}

      <CagedSelector value={fb.caged} onChange={fb.setCaged} />

      <Group label={t('display.label')}>
        <DisplayToggles fb={fb} />
      </Group>

      <FretboardPlayback
        playing={fb.playback.playing}
        onToggle={fb.playback.togglePlay}
        bpm={fb.playback.bpm}
        setBpm={fb.playback.setBpm}
        volume={fb.playback.volume}
        setVolume={fb.playback.setVolume}
        audioOn={fb.playback.audioOn}
        setAudioOn={fb.playback.setAudioOn}
        audioSupported={fb.playback.audioSupported}
        disabled={fb.mode === 'off' || fb.activeNotes.length === 0}
      />

      <Link
        href={fb.links.quiz}
        data-testid="fb-quiz-link"
        className="flex items-center gap-2 rounded-lg border border-dashed border-[var(--gold-dim)] bg-[var(--gold-tint)] px-3 py-2.5 text-xs font-medium text-[var(--gold-2)] no-underline"
      >
        <Sparkles size={13} />
        {t('quiz')}
      </Link>
    </aside>
  );
};
