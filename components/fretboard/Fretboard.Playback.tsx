import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Group } from './Fretboard.Primitives';
import { sectionLabel } from './fretboard.styles';

interface PlaybackProps {
  playing: boolean;
  onToggle: () => void;
  bpm: number;
  setBpm: (value: number) => void;
  volume: number;
  setVolume: (value: number) => void;
  audioOn: boolean;
  setAudioOn: (value: boolean) => void;
  audioSupported: boolean;
  disabled: boolean;
  /** Phone: the button sits on the main view; the sheet keeps the sliders. */
  hideButton?: boolean;
}

/** The big Play/Stop button; the phone shows it on the main view, outside the sheet. */
export const PlayButton = ({
  playing,
  onToggle,
  disabled,
}: {
  playing: boolean;
  onToggle: () => void;
  disabled: boolean;
}) => {
  const t = useTranslations('Fretboard');
  return (
    <button
      type="button"
      data-testid="fb-play"
      data-playing={playing}
      aria-pressed={playing}
      disabled={disabled}
      onClick={onToggle}
      style={{
        width: '100%',
        padding: '10px 12px',
        background: playing ? 'var(--gold-tint)' : 'var(--ink)',
        color: playing ? 'var(--gold-2)' : 'var(--paper)',
        border: playing ? '1px solid var(--gold-dim)' : '1px solid transparent',
        borderRadius: 8,
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
        fontSize: 13,
        fontWeight: 500,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
      }}
    >
      {playing ? <Pause size={13} /> : <Play size={13} />}
      {playing ? t('playback.stop') : t('playback.play')}
    </button>
  );
};

/** Walk the current scale or chord up the neck, one note per beat. */
export const FretboardPlayback = ({
  playing,
  onToggle,
  bpm,
  setBpm,
  volume,
  setVolume,
  audioOn,
  setAudioOn,
  audioSupported,
  disabled,
  hideButton = false,
}: PlaybackProps) => {
  const t = useTranslations('Fretboard');
  return (
    <Group
      label={t('playback.label')}
      aside={
        <span
          data-testid="fb-audio-state"
          style={{ ...sectionLabel, fontSize: 11, letterSpacing: '.1em' }}
        >
          {!audioSupported
            ? t('playback.unsupported')
            : audioOn
              ? t('playback.on')
              : t('playback.muted')}
        </span>
      }
    >
      {!hideButton && <PlayButton playing={playing} onToggle={onToggle} disabled={disabled} />}
      {!audioSupported && (
        <p
          data-testid="fb-audio-hint"
          className="mt-2 text-[11px] leading-snug text-[var(--ink-4)]"
        >
          {t('playback.unsupportedHint')}
        </p>
      )}

      <div
        style={{
          marginTop: hideButton ? 0 : 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <Slider
          id="bpm"
          label={t('playback.bpm')}
          min={60}
          max={200}
          value={bpm}
          onChange={setBpm}
          readout={`${bpm}`}
        />
        <Slider
          id="volume"
          label={t('playback.volume')}
          min={0}
          max={100}
          value={volume}
          onChange={setVolume}
          readout={`${volume}`}
        />
        <button
          type="button"
          data-testid="fb-mute"
          hidden={!audioSupported}
          aria-pressed={!audioOn}
          onClick={() => setAudioOn(!audioOn)}
          style={{
            padding: '6px 10px',
            border: '1px solid var(--rule)',
            background: 'var(--card)',
            color: 'var(--ink-3)',
            borderRadius: 6,
            fontSize: 11,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          {audioOn ? <Volume2 size={12} /> : <VolumeX size={12} />}
          {audioOn ? t('playback.mute') : t('playback.unmute')}
        </button>
      </div>
    </Group>
  );
};

const Slider = ({
  id,
  label,
  min,
  max,
  value,
  onChange,
  readout,
}: {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  readout: string;
}) => (
  <div>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        fontSize: 11,
        color: 'var(--ink-4)',
        fontFamily: 'var(--mono)',
      }}
    >
      <label htmlFor={`fb-${id}`}>{label}</label>
      <span data-testid={`fb-${id}-value`} style={{ color: 'var(--ink)' }}>
        {readout}
      </span>
    </div>
    <input
      id={`fb-${id}`}
      data-testid={`fb-${id}`}
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
      style={{ width: '100%', accentColor: 'var(--gold)' }}
    />
  </div>
);
