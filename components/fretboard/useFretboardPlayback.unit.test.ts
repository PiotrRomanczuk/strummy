/**
 * The walk behind "Play notes", on a fake clock and a fake AudioContext: it must
 * keep the tempo, follow what is on the board, and always come to an end.
 */

import { act, renderHook } from '@testing-library/react';

import { closeAudio, midiToFrequency, noteMidi } from './fretboard-audio.helpers';
import type { BoardCell } from './fretboard.helpers';
import { useFretboardPlayback } from './useFretboardPlayback';

const LOW_E: BoardCell[] = [
  { row: 5, fret: 0 },
  { row: 5, fret: 3 },
  { row: 5, fret: 5 },
];

/** Frequencies of the notes that sounded, in order. */
let heard: number[] = [];
let closed = 0;

const param = () => ({ setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} });
const node = () => ({ connect: () => node(), start: () => {}, stop: () => {} });

class FakeAudioContext {
  currentTime = 0;
  state = 'running';
  destination = {};
  createOscillator = () => ({
    ...node(),
    frequency: { ...param(), setValueAtTime: (hz: number) => heard.push(hz) },
  });
  createBiquadFilter = () => ({ ...node(), frequency: param() });
  createGain = () => ({ ...node(), gain: param() });
  resume = () => {};
  close = () => {
    closed += 1;
  };
}

const beat = (ms: number) => act(() => jest.advanceTimersByTime(ms));
const pitch = ({ row, fret }: BoardCell) => midiToFrequency(noteMidi(row, fret));

function start(run: BoardCell[]) {
  const hook = renderHook((props: BoardCell[]) => useFretboardPlayback(props), {
    initialProps: run,
  });
  return { ...hook, now: () => hook.result.current };
}

describe('useFretboardPlayback', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    heard = [];
    closed = 0;
    Object.defineProperty(window, 'AudioContext', {
      value: FakeAudioContext,
      configurable: true,
      writable: true,
    });
  });
  afterEach(() => {
    closeAudio();
    jest.useRealTimers();
    Object.defineProperty(window, 'AudioContext', { value: undefined, configurable: true });
  });

  it('plays the run note by note at the tempo and stops by itself', () => {
    const { now } = start(LOW_E);
    act(() => now().togglePlay());
    expect(now()).toMatchObject({ playing: true, playingCell: LOW_E[0] });

    beat(499);
    expect(now().playingCell).toEqual(LOW_E[0]);
    beat(1); // 120 bpm: a beat is 500 ms.
    expect(now().playingCell).toEqual(LOW_E[1]);
    beat(500);
    expect(now().playingCell).toEqual(LOW_E[2]);
    beat(500);
    expect(now()).toMatchObject({ playing: false, playingCell: null });
    expect(heard).toEqual(LOW_E.map(pitch));

    // The next press starts over from the first note.
    act(() => now().togglePlay());
    expect(now().playingCell).toEqual(LOW_E[0]);
  });

  it('takes a new tempo from the next beat on', () => {
    const { now } = start(LOW_E);
    act(() => now().togglePlay());
    act(() => now().setBpm(60));
    beat(500); // the beat already running keeps its length
    expect(now().playingCell).toEqual(LOW_E[1]);
    beat(999);
    expect(now().playingCell).toEqual(LOW_E[1]);
    beat(1);
    expect(now().playingCell).toEqual(LOW_E[2]);
  });

  it('stops at once on the second press and leaves no beat behind', () => {
    const { now } = start(LOW_E);
    act(() => now().togglePlay());
    act(() => now().togglePlay());
    expect(now()).toMatchObject({ playing: false, playingCell: null });
    beat(10_000);
    expect(now().playingCell).toBeNull();
    expect(heard).toHaveLength(1);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('follows the board when the key changes mid-walk', () => {
    const higher = LOW_E.map(({ row, fret }) => ({ row, fret: fret + 2 }));
    const { now, rerender } = start(LOW_E);
    act(() => now().togglePlay());
    rerender(higher);
    beat(500);
    expect(now().playingCell).toEqual(higher[1]);
  });

  it('ends when what it was playing is taken off the board', () => {
    const { now, rerender } = start(LOW_E);
    act(() => now().togglePlay());
    rerender([]);
    beat(500);
    expect(now()).toMatchObject({ playing: false, playingCell: null });
    expect(jest.getTimerCount()).toBe(0);
  });

  it('does not start with nothing to play', () => {
    const { now } = start([]);
    act(() => now().togglePlay());
    expect(now().playing).toBe(false);
    expect(jest.getTimerCount()).toBe(0);
  });

  it('muted, it still walks the neck but makes no sound', () => {
    const { now } = start(LOW_E);
    act(() => now().setAudioOn(false));
    act(() => now().togglePlay());
    beat(500);
    act(() => now().pluck(0, 0));
    expect(now().playingCell).toEqual(LOW_E[1]);
    expect(heard).toEqual([]);

    act(() => now().setAudioOn(true));
    beat(500);
    expect(heard).toEqual([pitch(LOW_E[2])]);
  });

  it('at volume 0 a tapped note is silent, above it the note sounds', () => {
    const { now } = start(LOW_E);
    act(() => now().setVolume(0));
    act(() => now().pluck(0, 5));
    expect(heard).toEqual([]);
    act(() => now().setVolume(1));
    act(() => now().pluck(0, 5));
    expect(heard).toEqual([440]);
  });

  it('leaving the page mid-walk cancels the beat and frees the sound device', () => {
    const { now, unmount } = start(LOW_E);
    act(() => now().togglePlay());
    unmount();
    expect(jest.getTimerCount()).toBe(0);
    expect(closed).toBe(1);
  });
});
