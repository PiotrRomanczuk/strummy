import { createTranslator } from 'next-intl';

import plMessages from '@/messages/pl.json';

import { durationParts, sessionWhen } from './practice-format.helpers';
import { buildPracticeInput, validatePracticeForm } from './log-form/practice-form.helpers';
import { sessionLine } from './practice-session-line.helpers';

const t = createTranslator({ locale: 'pl', messages: plMessages, namespace: 'Practice' });
const NOW = new Date('2026-12-09T20:00:00Z');

describe('durationParts', () => {
  it('words minutes, whole hours and hours with minutes', () => {
    expect(durationParts(45)).toEqual({ key: 'durationUnit', values: { minutes: 45 } });
    expect(durationParts(120)).toEqual({ key: 'durationH', values: { hours: 2 } });
    expect(durationParts(380)).toEqual({ key: 'durationHM', values: { hours: 6, minutes: 20 } });
  });
});

describe('sessionWhen / sessionLine', () => {
  it('prints "dziś, hh:mm" for a session of today, in Warsaw time', () => {
    expect(sessionWhen('2026-12-09T17:02:00Z', 'pl', NOW)).toMatchObject({
      isToday: true,
      time: '18:02',
    });
    const line = sessionLine(
      { created_at: '2026-12-09T17:02:00Z', duration_minutes: 15, bpm_practiced: 80 },
      'pl',
      t,
      NOW
    );
    expect(line).toBe('dziś, 18:02 · 15 min · 80 BPM');
  });

  it('prints the Polish date for an older session, without BPM when none was logged', () => {
    const line = sessionLine(
      { created_at: '2026-12-05T18:30:00Z', duration_minutes: 20, bpm_practiced: null },
      'pl',
      t,
      NOW
    );
    expect(line).toBe('5 gru, 19:30 · 20 min');
  });
});

describe('validatePracticeForm', () => {
  const ok = { songId: '', duration: 20 as number | '', bpm: '' as number | '', notes: '' };

  it('requires a whole duration of 1-480 minutes', () => {
    expect(validatePracticeForm(ok)).toEqual({});
    expect(validatePracticeForm({ ...ok, duration: '' }).duration).toBe('durationError');
    expect(validatePracticeForm({ ...ok, duration: 0 }).duration).toBe('durationError');
    expect(validatePracticeForm({ ...ok, duration: 481 }).duration).toBe('durationError');
    expect(validatePracticeForm({ ...ok, duration: 1.5 }).duration).toBe('durationError');
  });

  it('checks the BPM only with a song picked', () => {
    expect(validatePracticeForm({ ...ok, bpm: 5 })).toEqual({});
    expect(validatePracticeForm({ ...ok, songId: 's1', bpm: 5 }).bpm).toBe('bpmError');
    expect(validatePracticeForm({ ...ok, songId: 's1', bpm: 80 })).toEqual({});
  });
});

describe('buildPracticeInput', () => {
  it('leaves out an empty song, BPM without a song and blank notes', () => {
    expect(buildPracticeInput({ songId: '', duration: 15, bpm: 90, notes: '  ' })).toEqual({
      duration_minutes: 15,
    });
    expect(buildPracticeInput({ songId: 's1', duration: 15, bpm: 90, notes: ' x ' })).toEqual({
      duration_minutes: 15,
      song_id: 's1',
      bpm_practiced: 90,
      notes: 'x',
    });
  });
});
