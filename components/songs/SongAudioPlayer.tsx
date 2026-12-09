'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { SongAudioWaveform } from './SongAudioPlayer.Waveform';

type Props = {
  /** `songs.audio_files` — jsonb map of audio type to URL, or null/empty. */
  audioFiles: unknown;
};

const firstAudioUrl = (audioFiles: unknown): string | null => {
  if (!audioFiles || typeof audioFiles !== 'object' || Array.isArray(audioFiles)) return null;
  const values = Object.values(audioFiles as Record<string, unknown>);
  const url = values.find((v): v is string => typeof v === 'string' && v.length > 0);
  return url ?? null;
};

const formatTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

const SPEEDS = [0.75, 1] as const;

/**
 * Real audio playback (play/pause, seek, speed, loop) in the Claude Design
 * strip. The waveform is a stylised progress bar, not decoded audio.
 * Renders nothing when the song has no audio_files yet.
 */
export const SongAudioPlayer = ({ audioFiles }: Props) => {
  const t = useTranslations('Songs');
  const url = firstAudioUrl(audioFiles);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [loop, setLoop] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.playbackRate = speed;
  }, [speed]);

  if (!url) return null;

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      audio.play();
    } else {
      audio.pause();
    }
  };

  const toggleLoop = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.loop = !audio.loop;
    setLoop(audio.loop);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = Number(e.target.value);
  };

  const progress = duration > 0 ? currentTime / duration : 0;

  const pressed =
    'aria-pressed:border-[var(--gold-2)] aria-pressed:text-[var(--gold-2)] max-md:min-w-0';

  return (
    <div
      data-testid="song-audio-player"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[var(--rule)] bg-[var(--card)] px-4 py-3.5 md:grid md:grid-cols-[auto_minmax(0,1fr)_auto_auto] md:gap-[18px] md:px-[18px]"
    >
      <audio
        ref={audioRef}
        src={url}
        preload="metadata"
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
      />
      <button
        type="button"
        data-testid="audio-play-toggle"
        aria-label={isPlaying ? t('pauseAudio') : t('playAudio')}
        onClick={togglePlay}
        className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-[var(--paper)]"
      >
        {isPlaying ? (
          <Pause size={16} fill="currentColor" />
        ) : (
          <Play size={16} fill="currentColor" />
        )}
      </button>
      <div className="min-w-0 basis-full max-md:order-last md:basis-auto">
        <SongAudioWaveform
          progress={progress}
          duration={duration}
          currentTime={currentTime}
          onSeek={handleSeek}
        />
      </div>
      <span className="font-mono text-xs text-[var(--ink-3)]">
        <span className="text-[var(--ink)]">{formatTime(currentTime)}</span> /{' '}
        {formatTime(duration)}
      </span>
      <div className="flex gap-1 max-md:ml-auto">
        {SPEEDS.map((s) => (
          <Button
            key={s}
            type="button"
            variant="secondary"
            size="sm"
            data-testid={s === 1 ? 'audio-speed-toggle' : 'audio-speed-slow'}
            aria-pressed={speed === s}
            onClick={() => setSpeed(s)}
            title={t('audioSpeed')}
            className={pressed}
          >
            {s}×
          </Button>
        ))}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          data-testid="audio-loop-toggle"
          aria-pressed={loop}
          onClick={toggleLoop}
          title={t('loopAudio')}
          className={pressed}
        >
          {t('loopAudio')}
        </Button>
      </div>
    </div>
  );
};
