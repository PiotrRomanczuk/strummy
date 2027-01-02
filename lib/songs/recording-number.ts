import type { RecordingKind } from '@/schemas/SongRecordingSchema';

type Recording = { id: string; kind: RecordingKind };

/**
 * The 2 in "Hard part 2": which of its kind a recording is on its song, null for the only one. The song page and the
 * recording path share it, so a number means the same recording on both. `ofSong` is everybody's, oldest first.
 */
export const numberWithinKind = (recording: Recording, ofSong: Recording[]): number | null => {
  const same = ofSong.filter(({ kind }) => kind === recording.kind);
  return same.length > 1 ? same.findIndex(({ id }) => id === recording.id) + 1 : null;
};
