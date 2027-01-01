/**
 * Songs, and the exercises, videos and files of a song: any teacher adds one,
 * only whoever added it, or an admin, changes or removes it (owner decisions
 * 2026-12-23 and, for the song itself, 2026-12-29). A row with no author is the
 * admin's. The database says the same (migrations 20261224100000 and
 * 20261230160000); this is the check code makes BEFORE it writes
 * or calls Google Drive, because RLS refusing an update or a delete is not an
 * error: it changes 0 rows.
 *
 * `authorId` and `callerId` must be the same kind of id: a profile id for
 * `songs.created_by` and `song_exercises.created_by`, an auth user id for `song_videos.uploaded_by`
 * and `drive_files.uploaded_by`.
 */
export function mayChangeAuthored(
  authorId: string | null | undefined,
  callerId: string | null | undefined,
  isAdmin: boolean
): boolean {
  if (isAdmin) return true;
  return !!authorId && !!callerId && authorId === callerId;
}
