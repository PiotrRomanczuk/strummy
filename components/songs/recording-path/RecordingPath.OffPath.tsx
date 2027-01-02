import { getTranslations } from 'next-intl/server';

import type { RecordingPathView } from '@/lib/songs/recording-path/recording-path.types';

import { PATH_HEADING, PATH_LIST, PATH_ROW, RecordingLink, SongName } from './RecordingPath.Parts';

/** Recordings of songs the path does not ask for, so nothing recorded is out of sight. */
export const RecordingPathOffPath = async ({ items }: { items: RecordingPathView['offPath'] }) => {
  if (items.length === 0) return null;
  const t = await getTranslations('RecordingPath');

  return (
    <section aria-labelledby="recording-path-off" className="mt-8">
      <div className="flex items-baseline gap-2">
        <h2 id="recording-path-off" className={PATH_HEADING}>
          {t('offPath')}
        </h2>
        <span className="text-xs text-muted-foreground">
          {t('offPathCount', { count: items.length })}
        </span>
      </div>
      <ul className={PATH_LIST}>
        {items.map(({ recording, title, author }) => (
          <li key={recording.id} className={PATH_ROW}>
            <SongName title={title} note={author} songId={recording.songId} />
            <RecordingLink recording={recording} songTitle={title} />
          </li>
        ))}
      </ul>
    </section>
  );
};
