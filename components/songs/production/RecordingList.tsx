'use client';

import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { Button } from '@/components/ui/button';
import { Sliders, Video } from 'lucide-react';
import type { SongVideo, ProductionStatus } from '@/types/SongVideo';
import RecordingQualityForm from './RecordingQualityForm';
import { ProductionStatusBadge, type ProductionTone } from './ProductionStatusBadge';
import EmptyState from '@/components/shared/EmptyState';

const STATUS_TONE: Record<ProductionStatus, ProductionTone> = {
  idea: 'neutral',
  recording: 'warn',
  edited: 'info',
  ready: 'success',
};

const STATUS_LABEL_KEYS: Record<
  ProductionStatus,
  | 'productionStatusIdea'
  | 'productionStatusRecording'
  | 'productionStatusEdited'
  | 'productionStatusReady'
> = {
  idea: 'productionStatusIdea',
  recording: 'productionStatusRecording',
  edited: 'productionStatusEdited',
  ready: 'productionStatusReady',
};

interface Props {
  songId: string;
}

async function fetchRecordings(songId: string): Promise<SongVideo[]> {
  const res = await fetch(`/api/song/${songId}/videos`);
  if (!res.ok) throw new Error('Failed to load recordings');
  return ((await res.json()).videos ?? []) as SongVideo[];
}

export default function RecordingList({ songId }: Props) {
  const t = useTranslations('Songs');
  const { data = [], isLoading } = useQuery({
    queryKey: ['song-videos', songId],
    queryFn: () => fetchRecordings(songId),
  });
  const [editing, setEditing] = useState<SongVideo | null>(null);

  if (isLoading)
    return <p className="text-sm text-[var(--ink-4)]">{t('productionLoadingRecordings')}</p>;
  // There is no upload control on this tab yet — don't tell the teacher to use one that isn't there.
  if (data.length === 0)
    return <EmptyState variant="card" icon={Video} title={t('productionRecordingListEmpty')} />;

  return (
    <>
      <ul className="space-y-2">
        {data.map((rec) => (
          <li
            key={rec.id}
            className="flex items-center justify-between gap-3 rounded-lg border border-[var(--rule)] bg-[var(--card)] px-3 py-2"
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{rec.title || rec.filename}</div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[var(--ink-4)]">
                <ProductionStatusBadge tone={STATUS_TONE[rec.production_status]}>
                  {t(STATUS_LABEL_KEYS[rec.production_status])}
                </ProductionStatusBadge>
                {rec.is_recording_correct && <span>· {t('productionTakeOkTag')}</span>}
                {rec.is_well_lit && <span>· {t('productionLitTag')}</span>}
                {rec.is_audio_mixed && <span>· {t('productionMixedTag')}</span>}
                {rec.is_video_edited && <span>· {t('productionStatusEdited')}</span>}
                {rec.mic_type && <span>· {rec.mic_type}</span>}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEditing(rec)}>
              <Sliders className="mr-1 h-4 w-4" />
              {t('productionQualityButton')}
            </Button>
          </li>
        ))}
      </ul>

      <ResponsiveDialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>{t('productionRecordingQualityTitle')}</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          {editing && (
            <RecordingQualityForm
              songId={songId}
              recording={editing}
              onSaved={() => setEditing(null)}
            />
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>
    </>
  );
}
