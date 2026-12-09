'use client';

import { useCallback, useEffect, useState } from 'react';

export interface NowPlayingTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  url: string;
  coverUrl: string | null;
  isPlaying: boolean;
}

/** `checking` lasts until the first fetch settles, so "not connected" is never shown early. */
export type ConnectionStatus = 'checking' | 'connected' | 'disconnected';

export function useSpotifyConnection() {
  const [status, setStatus] = useState<ConnectionStatus>('checking');
  const [track, setTrack] = useState<NowPlayingTrack | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [hasNetworkError, setHasNetworkError] = useState(false);

  const check = useCallback(async () => {
    setIsTesting(true);
    setHasNetworkError(false);
    try {
      const res = await fetch('/api/spotify/now-playing');
      if (res.status === 503) {
        setStatus('disconnected');
        setTrack(null);
        return;
      }
      const body = await res.json();
      setStatus('connected');
      setTrack(body.playing ? (body.track as NowPlayingTrack) : null);
    } catch {
      setHasNetworkError(true);
      setStatus((current) => (current === 'checking' ? 'disconnected' : current));
    } finally {
      setIsTesting(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount
    void check();
  }, [check]);

  return { status, track, isTesting, hasNetworkError, check };
}
