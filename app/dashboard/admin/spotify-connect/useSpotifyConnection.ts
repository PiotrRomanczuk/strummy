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

/** `network`: the request did not complete; `server`: the API answered with an error (not 503). */
export type ConnectionError = 'network' | 'server' | null;

export function useSpotifyConnection() {
  const [status, setStatus] = useState<ConnectionStatus>('checking');
  const [track, setTrack] = useState<NowPlayingTrack | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [error, setError] = useState<ConnectionError>(null);

  const check = useCallback(async () => {
    setIsTesting(true);
    setError(null);
    try {
      const res = await fetch('/api/spotify/now-playing');
      if (res.status === 503) {
        setStatus('disconnected');
        setTrack(null);
        return;
      }
      if (!res.ok) {
        // 502 (Spotify refused, e.g. a revoked token), 401/403: not a working connection.
        // Offer to reconnect instead of claiming a connection that does not work.
        setError('server');
        setTrack(null);
        setStatus('disconnected');
        return;
      }
      const body = await res.json();
      setStatus('connected');
      setTrack(body.playing ? (body.track as NowPlayingTrack) : null);
    } catch {
      setError('network');
      setStatus((current) => (current === 'checking' ? 'disconnected' : current));
    } finally {
      setIsTesting(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch on mount
    void check();
  }, [check]);

  return { status, track, isTesting, error, check };
}
