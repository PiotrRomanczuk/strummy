import 'server-only';

import { createLogger } from '@/lib/logger';
import { activeTeachersOf, ownName, sendInAppNotice } from '@/lib/services/in-app-notice';
import type { SongRequestRow } from '@/schemas/SongRequestSchema';

const log = createLogger('song-requests');

/**
 * Tells every teacher who teaches the signed-in student that they asked for a
 * song. The request is already saved, so a failed notice never fails the caller.
 */
export async function notifySongRequested(
  request: Pick<SongRequestRow, 'id' | 'student_id' | 'title'>
): Promise<void> {
  try {
    const teachers = await activeTeachersOf(request.student_id);
    if (teachers.length === 0) return;
    const values = {
      studentName: await ownName(request.student_id),
      songTitle: request.title,
    };
    for (const recipientId of teachers.filter((id) => id !== request.student_id)) {
      await sendInAppNotice({
        type: 'song_request_submitted',
        recipientId,
        entity: { type: 'song_request', id: request.id },
        values,
      });
    }
  } catch (error) {
    log.error('notice about a song request failed', {
      requestId: request.id,
      reason: error instanceof Error ? error.name : 'unknown',
    });
  }
}
