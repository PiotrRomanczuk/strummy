'use client';

import { useEffect } from 'react';

import { logger } from '@/lib/logger';

import { TabViewerControls, type TabViewerLabels } from './TabViewer.Controls';
import { TabViewerError, TabViewerSkeleton } from './TabViewer.Notices';
import { useAlphaTab } from './useAlphaTab';

type Props = {
  /** The admin-only route that streams the Guitar Pro file. */
  fileUrl: string;
  /** The admin-only route that serves alphaTab's font and soundfont. */
  assetsUrl: string;
  /** The track shown first (the first guitar part, not a vocal line). */
  initialTrack?: number;
  labels: TabViewerLabels & { error: string; errorHint: string; download: string };
};

/** alphaTab: the score as notation + tablature, played back with a soundfont, cursor following. */
export function TabViewer({ fileUrl, assetsUrl, initialTrack = 0, labels }: Props) {
  const { containerRef, viewportRef, state, actions } = useAlphaTab(
    fileUrl,
    assetsUrl,
    initialTrack
  );
  const { error, isRendered, isPlayerReady } = state;

  // The exception text is for the console, never for the person looking at the page.
  useEffect(() => {
    if (error) logger.error('Lab tab viewer failed:', error);
  }, [error]);

  const status = error
    ? ''
    : !isRendered
      ? labels.loading
      : !isPlayerReady
        ? labels.playerLoading
        : '';
  return (
    <div className="space-y-3">
      <TabViewerControls state={state} actions={actions} labels={labels} />
      <p role="status" aria-live="polite" className="min-h-4 text-xs text-muted-foreground">
        {status}
      </p>
      {error && (
        <TabViewerError
          title={labels.error}
          hint={labels.errorHint}
          downloadLabel={labels.download}
          fileUrl={fileUrl}
        />
      )}
      {/* alphaTab draws black notation, so the sheet stays light in dark mode too. */}
      <div className="relative">
        <div
          ref={viewportRef}
          className="max-h-[75vh] min-h-48 overflow-auto rounded-lg border bg-white text-black dark:border-input dark:bg-neutral-100"
        >
          <div ref={containerRef} data-testid="alphatab-score" />
        </div>
        {!isRendered && !error && <TabViewerSkeleton />}
      </div>
    </div>
  );
}
