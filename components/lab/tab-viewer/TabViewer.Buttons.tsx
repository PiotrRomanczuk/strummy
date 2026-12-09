'use client';

import { Button } from '@/components/ui/button';
import type { TabViewerLabels } from './TabViewer.Controls';
import type { TabViewerActions, TabViewerState } from './useAlphaTab.types';

type Props = { state: TabViewerState; actions: TabViewerActions; labels: TabViewerLabels };

function Toggle({
  isOn,
  onClick,
  children,
}: {
  isOn: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={isOn ? 'default' : 'outline'}
      aria-pressed={isOn}
      onClick={onClick}
      className="px-1 max-md:min-h-11 md:px-3"
    >
      {children}
    </Button>
  );
}

/** Play/Pause and Stop; both stay off until the soundfont is loaded. Renders grid items (a fragment). */
export function TabViewerTransport({ state, actions, labels }: Props) {
  const isDisabled = !state.isPlayerReady;
  return (
    <>
      <Button
        type="button"
        size="sm"
        disabled={isDisabled}
        onClick={actions.playPause}
        className="max-md:min-h-11"
      >
        {state.isPlaying ? labels.pause : labels.play}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={isDisabled}
        onClick={actions.stop}
        className="max-md:min-h-11"
      >
        {labels.stop}
      </Button>
    </>
  );
}

/** Metronome, count-in and loop switches. Renders grid items (a fragment). */
export function TabViewerToggles({ state, actions, labels }: Props) {
  return (
    <>
      <Toggle isOn={state.hasMetronome} onClick={actions.toggleMetronome}>
        {labels.metronome}
      </Toggle>
      <Toggle isOn={state.hasCountIn} onClick={actions.toggleCountIn}>
        {labels.countIn}
      </Toggle>
      <Toggle isOn={state.isLooping} onClick={actions.toggleLoop}>
        {labels.loop}
      </Toggle>
    </>
  );
}
