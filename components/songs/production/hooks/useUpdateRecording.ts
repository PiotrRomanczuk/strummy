'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import type { SongVideo } from '@/types/SongVideo';
import type { z } from 'zod';
import { UpdateSongVideoInputSchema } from '@/schemas/SongVideoSchema';
import { productionErrorKey, throwProductionError } from './production-error.helpers';

export type UpdateRecordingInput = z.infer<typeof UpdateSongVideoInputSchema>;

export function useUpdateRecording(songId: string) {
  const qc = useQueryClient();
  const d = useTranslations('Songs.detailPage');
  const tError = useTranslations('Songs.productionErrors');
  return useMutation({
    mutationFn: async ({ videoId, input }: { videoId: string; input: UpdateRecordingInput }) => {
      const res = await fetch(`/api/song/${songId}/videos/${videoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      if (!res.ok) await throwProductionError(res);
      return (await res.json()).video as SongVideo;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['song-videos', songId] });
      toast.success(d('toastRecordingSaved'));
    },
    onError: (err: Error) => toast.error(tError(productionErrorKey(err))),
  });
}
