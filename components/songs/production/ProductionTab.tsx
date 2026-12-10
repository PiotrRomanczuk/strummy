'use client';

import { useTranslations } from 'next-intl';
import { Card, CardHeader } from '../SongPrimitives';
import RecordingList from './RecordingList';
import PostList from './PostList';

interface Props {
  songId: string;
}

export default function ProductionTab({ songId }: Props) {
  const t = useTranslations('Songs');

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader eyebrow={t('tabProduction')} title={t('productionRecordingsHeading')} />
        <div className="px-5 pb-5 md:px-6">
          <RecordingList songId={songId} />
        </div>
      </Card>

      <Card>
        <CardHeader eyebrow={t('tabProduction')} title={t('productionContentPostsHeading')} />
        <div className="px-5 pb-5 md:px-6">
          <PostList songId={songId} />
        </div>
      </Card>
    </div>
  );
}
