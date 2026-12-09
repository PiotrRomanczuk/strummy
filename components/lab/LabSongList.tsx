import { getTranslations } from 'next-intl/server';

import { DataList, DataListCell, DataListRow } from '@/components/shared/DataList';
import { Badge } from '@/components/ui/badge';
import type { SongEntity } from '@/lib/private-data/private-data.types';

import { LAB_PATH } from './lab.helpers';

type Props = {
  songs: SongEntity[];
  labels: Record<string, string>;
};

const TEMPLATE = 'minmax(0, 1fr) minmax(0, 1.2fr) 80px';

export async function LabSongList({ songs, labels }: Props) {
  const t = await getTranslations('Lab.songs');
  const columns = [
    { label: t('columnSong') },
    { label: t('columnSources') },
    { label: t('columnTabs'), align: 'right' as const },
  ];
  return (
    <DataList
      columns={columns}
      template={TEMPLATE}
      empty={<p className="text-center text-sm text-muted-foreground">{t('empty')}</p>}
    >
      {songs.map((song) => {
        const sourceLabels = Object.keys(song.sources).map((source) => labels[source] ?? source);
        return (
          <DataListRow
            key={song.id}
            template={TEMPLATE}
            href={`${LAB_PATH}/songs/${song.id}`}
            label={song.title || '—'}
            mobileMeta={sourceLabels.join(' · ')}
          >
            <div className="min-w-0">
              <span className="block truncate font-medium text-foreground">
                {song.title || '—'}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{song.artist}</span>
            </div>
            <DataListCell>
              <span className="flex flex-wrap gap-1">
                {sourceLabels.map((label) => (
                  <Badge key={label} variant="outline" className="text-[11px]">
                    {label}
                  </Badge>
                ))}
              </span>
            </DataListCell>
            <DataListCell align="right">{song.tabs || ''}</DataListCell>
          </DataListRow>
        );
      })}
    </DataList>
  );
}
