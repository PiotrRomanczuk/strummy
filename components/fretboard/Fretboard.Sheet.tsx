'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@/components/ui/drawer';

import { FRETBOARD_STYLES } from './fretboard.constants';
import { CagedSelector } from './Fretboard.CagedSelector';
import { DisplayToggles } from './Fretboard.Controls';
import { FretboardPlayback } from './Fretboard.Playback';
import { Group, Segmented } from './Fretboard.Primitives';
import { ChordSelector, ScaleSelector } from './Fretboard.Selectors';
import type { FretMode } from './fretboard.helpers';
import type { FretboardExplorerApi } from './useFretboardExplorer';

const MODE_VALUES: FretMode[] = ['scale', 'chord', 'off'];

type Props = { fb: FretboardExplorerApi; open: boolean; onOpenChange: (open: boolean) => void };

/** Phone settings: mode, scale or chord, CAGED, display, board style, sound. Applies live. */
export const FretboardSettingsSheet = ({ fb, open, onOpenChange }: Props) => {
  const t = useTranslations('Fretboard');
  const modes = MODE_VALUES.map((value) => ({ value, label: t(`mode.${value}`) }));
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent role="dialog" aria-modal="true" aria-labelledby="fb-sheet-title">
        <div data-testid="fb-controls" className="flex flex-col gap-[18px] px-5 pt-2 pb-0">
          <div>
            <DrawerTitle id="fb-sheet-title">{t('mobile.controls')}</DrawerTitle>
            <DrawerDescription className="sr-only">{t('mobile.sheetHint')}</DrawerDescription>
          </div>

          <Group label={t('mode.label')}>
            <Segmented
              testId="fb-mode"
              label={t('mode.group')}
              value={fb.mode}
              onChange={fb.setMode}
              options={modes}
            />
          </Group>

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

          <Group label={t('style.label')}>
            <Segmented
              testId="fb-style"
              label={t('style.group')}
              value={fb.style}
              onChange={fb.setStyle}
              options={FRETBOARD_STYLES.map(({ value }) => ({
                value,
                label: t(`style.${value}`),
              }))}
            />
          </Group>

          <FretboardPlayback
            hideButton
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

          {/* Stays in view while the sheet scrolls; clears the home indicator. */}
          <div className="sticky bottom-0 -mx-5 border-t border-[var(--rule)] bg-background px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <DrawerClose asChild>
              <Button type="button" data-testid="fb-sheet-done" className="w-full">
                {t('mobile.done')}
              </Button>
            </DrawerClose>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
};
