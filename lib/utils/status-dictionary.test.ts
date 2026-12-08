import { Constants } from '@/types/database.types';
import enMessages from '@/messages/en.json';
import plMessages from '@/messages/pl.json';
import {
  STATUS_DICTIONARY,
  STATUS_TONE_CLASSES,
  getStatusEntry,
  getStatusEntryClasses,
  type StatusGroup,
  type StatusTone,
} from './status-dictionary';

const ENUMS = Constants.public.Enums;

// Group → every value the database (or the code, for derived ones) can produce.
const SOURCES: Record<StatusGroup, readonly string[]> = {
  lesson: ENUMS.lesson_status,
  lessonDerived: ['overdue', 'awaiting_confirmation'],
  assignment: ENUMS.assignment_status,
  songProgress: [...ENUMS.song_progress_status, ...ENUMS.lesson_song_status],
  purchase: ['pending', 'paid', 'cancelled', 'disabled'],
  student: [...ENUMS.student_status, 'shadow', 'invited'],
  studentPipeline: ENUMS.student_pipeline_status,
  health: ['on_track', 'watch', 'at_risk'],
  songRequest: ['pending', 'approved', 'rejected'],
};

const TONES: StatusTone[] = ['neutral', 'info', 'gold', 'ok', 'danger'];
type Labels = Record<string, Record<string, string>>;
const labels = {
  pl: (plMessages as { StatusBadge: Labels }).StatusBadge,
  en: (enMessages as { StatusBadge: Labels }).StatusBadge,
};

describe('status dictionary', () => {
  const groups = Object.keys(SOURCES) as StatusGroup[];

  it.each(groups)('%s: every value has a tone', (group) => {
    const missing = SOURCES[group].filter((v) => !(v in STATUS_DICTIONARY[group]));
    expect(missing).toEqual([]);
  });

  it.each(groups)('%s: every value has a pl and en label', (group) => {
    for (const locale of ['pl', 'en'] as const) {
      const missing = SOURCES[group].filter((v) => !labels[locale][group]?.[v]);
      expect(missing).toEqual([]);
    }
  });

  it.each(groups)('%s: dictionary has no entry without a source value', (group) => {
    const extra = Object.keys(STATUS_DICTIONARY[group]).filter((k) => !SOURCES[group].includes(k));
    expect(extra).toEqual([]);
  });

  it.each(TONES)('tone %s has classes with a dark variant', (tone) => {
    expect(STATUS_TONE_CLASSES[tone]).toContain('dark:bg-');
    expect(STATUS_TONE_CLASSES[tone]).toContain('dark:text-');
  });

  it('outline entries drop the fill and add a ring', () => {
    const classes = getStatusEntryClasses(getStatusEntry('songRequest', 'rejected'));
    expect(classes).toContain('bg-transparent');
    expect(classes).toContain('ring-1');
  });

  it('unknown status or group falls back to neutral without throwing', () => {
    expect(getStatusEntry('lesson', 'NOPE')).toEqual({ tone: 'neutral' });
    expect(getStatusEntry('nope' as StatusGroup, 'x')).toEqual({ tone: 'neutral' });
  });
});
