import 'server-only';

import { BEGINNER_PATH } from '@/lib/songs/recording-path/beginner-path';
import { numberWithinKind } from '@/lib/songs/recording-number';
import { buildRecordingPath } from '@/lib/songs/recording-path/build-recording-path';
import type {
  CatalogueSong,
  PathRecording,
  RecordingPathLevel,
  RecordingPathView,
} from '@/lib/songs/recording-path/recording-path.types';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { SongRecordingRowSchema } from '@/schemas/SongRecordingSchema';

import { fetchAllRows } from './fetch-all-rows';

type Db = Awaited<ReturnType<typeof createTypedClient>>;

/** Every song and exercise that is not deleted, oldest first. */
async function readCatalogue(db: Db): Promise<CatalogueSong[]> {
  const rows = await fetchAllRows(
    (from, to) =>
      db
        .from('songs')
        .select('id, title, author, exercise_key')
        .is('deleted_at', null)
        .order('created_at')
        .order('id')
        .range(from, to),
    'recording path, songs'
  );
  return rows.map(({ exercise_key: exerciseKey, ...song }) => ({ ...song, exerciseKey }));
}

/** This person's recordings. It reads everybody's, in the order of the song page, because that page numbers them all. */
async function readRecordingsBy(db: Db, profileId: string): Promise<PathRecording[]> {
  const rows = await fetchAllRows(
    (from, to) =>
      db
        .from('song_recordings')
        .select('id, song_id, kind, url, created_at, created_by')
        .order('created_at')
        .order('id')
        .range(from, to),
    'recording path, recordings'
  );
  const everybodys = rows.map((row) => ({
    id: row.id,
    songId: row.song_id,
    kind: SongRecordingRowSchema.shape.kind.parse(row.kind),
    url: row.url,
    createdAt: row.created_at,
    createdBy: row.created_by,
  }));
  return everybodys
    .filter(({ createdBy }) => createdBy === profileId)
    .map(({ createdBy: _mine, ...recording }) => ({
      ...recording,
      number: numberWithinKind(
        recording,
        everybodys.filter(({ songId }) => songId === recording.songId)
      ),
    }));
}

/**
 * The path with the recordings this person made, read under their session. A failed read throws: the page then shows
 * an error, not a path on which nothing is recorded.
 */
export async function getRecordingPath(
  profileId: string,
  level: RecordingPathLevel = BEGINNER_PATH
): Promise<RecordingPathView> {
  const db = await createTypedClient();
  const [catalogue, recordings] = await Promise.all([
    readCatalogue(db),
    readRecordingsBy(db, profileId),
  ]);
  return buildRecordingPath(level, catalogue, recordings);
}
