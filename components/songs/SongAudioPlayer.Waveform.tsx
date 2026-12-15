'use client';

import { useTranslations } from 'next-intl';

// Rounded to whole pixels: server and browser trig differ in the last float
// digits, and an unrounded height made every bar a hydration mismatch.
const BARS = Array.from({ length: 64 }, (_, i) =>
  Math.round(8 + Math.abs(Math.sin(i * 0.5) + Math.cos(i * 0.13)) * 14)
);

/**
 * The mockup's waveform: 64 bars, gold up to the play head. A transparent
 * range input on top does the seeking, so it stays keyboard-accessible.
 */
export const SongAudioWaveform = ({
  progress,
  duration,
  currentTime,
  onSeek,
}: {
  progress: number;
  duration: number;
  currentTime: number;
  onSeek: (e: React.ChangeEvent<HTMLInputElement>) => void;
}) => {
  const t = useTranslations('Songs');
  const played = Math.round(progress * BARS.length);
  return (
    <div className="relative flex h-9 min-w-0 items-center gap-0.5 overflow-hidden">
      {BARS.map((h, i) => (
        <div
          key={i}
          // The bar's height is the one runtime value; everything else is a class.
          style={{ height: h }}
          className={`w-[3px] flex-none rounded-[1px] ${i < played ? 'bg-[var(--gold-2)]' : 'bg-[var(--ink-5)]'}`}
        />
      ))}
      <input
        type="range"
        data-testid="audio-seek"
        aria-label={t('audioSeek')}
        min={0}
        max={duration || 0}
        step={0.1}
        value={currentTime}
        onChange={onSeek}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      />
    </div>
  );
};
