import { getTranslations } from 'next-intl/server';

import { mayChangeAuthored } from '@/lib/access/song-content-author';
import { listRecordingsOfSong } from '@/lib/services/song-recordings';
import type { SongRecording } from '@/schemas/SongRecordingSchema';

import { Card, CardHeader } from '../SongPrimitives';
import { SongRecordingAddButton } from './SongRecordingsCard.AddButton';
import { SongRecordingsList } from './SongRecordingsCard.List';

type Props = {
  songId: string;
  /** Staff add links; whoever added one, or an admin, removes it. */
  canEdit: boolean;
  isAdmin: boolean;
  viewerProfileId: string | null;
};

/** "Fragment", or "Fragment 1", "Fragment 2" when the song has several of one kind. */
const labelsOf = (recordings: SongRecording[], kindName: (kind: SongRecording['kind']) => string) =>
  recordings.map(({ id, kind }) => {
    const same = recordings.filter((recording) => recording.kind === kind);
    const n = same.findIndex((recording) => recording.id === id) + 1;
    return same.length > 1 ? `${kindName(kind)} ${n}` : kindName(kind);
  });

/**
 * The teacher's own recordings of the song (#4206): links to YouTube, played here, and to TikTok, opened there.
 * RLS gives a student only the songs in their repertoire or lessons. Without recordings a student sees no card;
 * staff see it, because that is where one is added.
 */
export const SongRecordingsCard = async ({ songId, canEdit, isAdmin, viewerProfileId }: Props) => {
  const recordings = await listRecordingsOfSong(songId);
  if (recordings?.length === 0 && !canEdit) return null;

  const t = await getTranslations('SongRecordings');
  const labels = labelsOf(recordings ?? [], (kind) => t(`kinds.${kind}`));

  return (
    <Card>
      <CardHeader
        eyebrow={t('eyebrow')}
        title={t('title')}
        action={canEdit ? <SongRecordingAddButton songId={songId} /> : undefined}
      />
      <div className="px-5 pb-5 md:px-6">
        {recordings && recordings.length > 0 ? (
          <SongRecordingsList
            recordings={recordings.map((recording, i) => ({
              id: recording.id,
              url: recording.url,
              label: labels[i],
              canDelete:
                canEdit && mayChangeAuthored(recording.createdBy, viewerProfileId, isAdmin),
            }))}
          />
        ) : (
          <p className="text-[13px] text-[var(--ink-3)]">{t(recordings ? 'empty' : 'loadError')}</p>
        )}
      </div>
    </Card>
  );
};
