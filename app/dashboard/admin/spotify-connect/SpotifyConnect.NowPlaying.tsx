import Image from 'next/image';
import { useTranslations } from 'next-intl';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { NowPlayingTrack } from './useSpotifyConnection';

export function SpotifyConnectNowPlaying({ track }: { track: NowPlayingTrack }) {
  const t = useTranslations('SpotifyConnect');

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t('nowPlayingTitle')}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          {track.coverUrl && (
            <Image
              src={track.coverUrl}
              alt={t('coverAlt', { album: track.album })}
              width={80}
              height={80}
              className="size-20 rounded-lg object-cover shadow"
            />
          )}
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{track.title}</p>
            <p className="text-muted-foreground truncate">{track.artist}</p>
            <p className="text-muted-foreground truncate text-sm">{track.album}</p>
            <Badge variant={track.isPlaying ? 'completed' : 'not-started'} className="mt-1">
              {track.isPlaying ? t('playing') : t('paused')}
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
