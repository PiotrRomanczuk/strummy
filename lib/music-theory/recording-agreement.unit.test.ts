/**
 * Recording agreement (SNG-13): key spelling and relation, duration and tempo tolerance. The boundaries are
 * pinned on purpose: the admin statistics call a song "wrong" or "explained" from these three functions.
 */

import { durationMatches, keyAgreement, musicKey, tempoAgreement } from './recording-agreement';

describe('musicKey', () => {
  it.each([
    [{ tonic: 'C', scale: 'major' }, 'C'],
    [{ tonic: 'F#', scale: 'major' }, 'F#'],
    [{ tonic: 'F#', scale: 'minor' }, 'F#m'],
    [{ tonic: 'Eb', scale: 'minor' }, 'Ebm'],
    // The music_key enum has no "Abm": only its enharmonic G#m.
    [{ tonic: 'Ab', scale: 'minor' }, 'G#m'],
    [{ tonic: 'Ab', scale: 'major' }, 'Ab'],
  ])('labels %j as %s', (key, expected) => {
    expect(musicKey(key)).toBe(expected);
  });
});

describe('keyAgreement', () => {
  it('has no verdict without an entered key', () => {
    expect(keyAgreement(null, 'C')).toBeNull();
    expect(keyAgreement('', 'C')).toBeNull();
  });

  it.each([
    ['C', 'C'],
    ['F#m', 'F#m'],
    ['Db', 'C#'],
    ['Gb', 'F#'],
    ['D#', 'Eb'],
    ['G#m', 'G#m'],
    ['Bbm', 'Bbm'],
    ['A#m', 'Bbm'],
  ])('reads %s and %s as the same key (enharmonic spellings included)', (stored, heard) => {
    expect(keyAgreement(stored, heard)).toBe('same');
  });

  it.each([
    ['C', 'Am'],
    ['Am', 'C'],
    ['F#m', 'A'],
    ['E', 'C#m'],
    ['G#m', 'B'],
    ['Eb', 'Cm'],
  ])('calls %s and %s relative (major and its relative minor)', (stored, heard) => {
    expect(keyAgreement(stored, heard)).toBe('relative');
  });

  it.each([
    ['C', 'D'],
    ['C', 'Cm'],
    ['Am', 'Em'],
    ['C', 'Em'],
    ['A', 'Am'],
    ['F#m', 'Bb'],
  ])('calls %s and %s different', (stored, heard) => {
    expect(keyAgreement(stored, heard)).toBe('different');
  });
});

describe('durationMatches', () => {
  it('has no verdict without both lengths', () => {
    expect(durationMatches(null, 200)).toBeNull();
    expect(durationMatches(200_000, undefined)).toBeNull();
    expect(durationMatches(0, 200)).toBeNull();
  });

  it('allows 4% of a long song', () => {
    // 300 s -> 12 s slack (4%) beats the 6 s floor.
    expect(durationMatches(300_000, 312)).toBe(true);
    expect(durationMatches(300_000, 288)).toBe(true);
    expect(durationMatches(300_000, 312.1)).toBe(false);
    expect(durationMatches(300_000, 287.9)).toBe(false);
  });

  it('allows at least 6 seconds for a short song', () => {
    // 60 s -> 4% is 2.4 s, so the 6 s floor applies.
    expect(durationMatches(60_000, 66)).toBe(true);
    expect(durationMatches(60_000, 54)).toBe(true);
    expect(durationMatches(60_000, 66.1)).toBe(false);
  });
});

describe('tempoAgreement', () => {
  it('has no verdict without both tempos', () => {
    expect(tempoAgreement(null, 100)).toBeNull();
    expect(tempoAgreement(100, null)).toBeNull();
    expect(tempoAgreement(0, 100)).toBeNull();
  });

  it('is "same" within 3% of the measured tempo, both ways', () => {
    expect(tempoAgreement(100, 100)).toBe('same');
    expect(tempoAgreement(97, 100)).toBe('same');
    expect(tempoAgreement(103, 100)).toBe('same');
    expect(tempoAgreement(96, 100)).toBe('different');
    expect(tempoAgreement(104, 100)).toBe('different');
  });

  it('names half and double time apart from a plain error', () => {
    expect(tempoAgreement(60, 120)).toBe('half_double');
    expect(tempoAgreement(240, 120)).toBe('half_double');
    expect(tempoAgreement(61, 120)).toBe('half_double');
    expect(tempoAgreement(90, 120)).toBe('different');
  });
});
