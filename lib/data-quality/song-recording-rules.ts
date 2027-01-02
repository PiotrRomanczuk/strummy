import type { MismatchField } from '@/lib/repertoire-stats/mismatches';
import type { QualityRule } from './quality.types';
import type { SongQualityRecord } from './song-quality-record';

/** A field that disagrees with the recording, unexplained (tuning, capo, relative key… do not count). */
const recordingRule = (field: MismatchField, weight: 1 | 2): QualityRule<SongQualityRecord> => ({
  id: `song.${field}-recording`,
  dimension: 'consistency',
  weight,
  appliesTo: (s) => !!s.recording?.[field],
  check: (s) => s.recording?.[field] !== 'error',
  fixField: field === 'duration' ? undefined : field,
});

export const RECORDING_RULES: QualityRule<SongQualityRecord>[] = [
  recordingRule('key', 2),
  recordingRule('tempo', 2),
  recordingRule('chords', 2),
  recordingRule('duration', 1),
];
