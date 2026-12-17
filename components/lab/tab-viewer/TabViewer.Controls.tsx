'use client';

import { TabViewerToggles, TabViewerTransport } from './TabViewer.Buttons';
import { LabeledSelect } from './TabViewer.Selects';
import type { TabViewerActions, TabViewerState } from './useAlphaTab.types';

export type TabViewerLabels = {
  play: string;
  pause: string;
  stop: string;
  speed: string;
  metronome: string;
  countIn: string;
  loop: string;
  track: string;
  zoom: string;
  loading: string;
  playerLoading: string;
};

const SPEEDS = [0.25, 0.5, 0.75, 0.9, 1, 1.25, 1.5];
const SCALES = [0.6, 0.8, 1, 1.2, 1.5];

type Props = { state: TabViewerState; actions: TabViewerActions; labels: TabViewerLabels };

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

/**
 * The transport and view controls above the score. One row from md up; on a phone two rows
 * (transport + speed, then the toggles + zoom) and the track picker, when there is one, under them.
 */
export function TabViewerControls({ state, actions, labels }: Props) {
  const trackName = (index: number) =>
    state.tracks.find((track) => track.index === index)?.name ?? `#${index + 1}`;
  return (
    <div
      className="grid grid-cols-4 items-end gap-2 md:flex md:flex-wrap md:items-center"
      role="toolbar"
    >
      <TabViewerTransport state={state} actions={actions} labels={labels} />
      <LabeledSelect
        label={labels.speed}
        value={state.speed}
        options={SPEEDS}
        onChange={actions.setSpeed}
        format={percent}
        className="col-span-2"
      />
      <TabViewerToggles state={state} actions={actions} labels={labels} />
      <LabeledSelect
        label={labels.zoom}
        value={state.scale}
        options={SCALES}
        onChange={actions.setScale}
        format={percent}
        className="md:order-last md:ml-auto"
      />
      {state.tracks.length > 1 && (
        <LabeledSelect
          label={labels.track}
          value={state.selectedTrack}
          options={state.tracks.map((track) => track.index)}
          onChange={actions.selectTrack}
          format={trackName}
          className="col-span-4 md:col-span-1 md:max-w-64"
        />
      )}
    </div>
  );
}
