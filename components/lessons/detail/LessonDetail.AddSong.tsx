'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { updateLessonSongs } from '@/app/dashboard/lessons/actions';
import { SongSelect } from '@/components/songs/song-picker';
import type { SongOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';
import { lessonGhostButtonClass } from './lesson-detail.styles';

/** "+ Add song" ghost button; opens the searchable song picker over the library. */
export const LessonAddSong = ({
  lessonId,
  currentIds,
  library,
  className,
}: {
  lessonId: string;
  currentIds: string[];
  library: SongOption[];
  /** Replaces the ghost-button look (the phone's sticky bar). */
  className?: string;
}) => {
  const t = useTranslations('Lessons');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <SongSelect
      ariaLabel={t('addSong')}
      songs={library.filter((s) => !currentIds.includes(s.id))}
      value=""
      disabled={isPending}
      className={cn('ui-tap', className ?? lessonGhostButtonClass, isPending && 'opacity-60')}
      onChange={(id) => {
        if (!id) return;
        startTransition(async () => {
          try {
            await updateLessonSongs(lessonId, [...currentIds, id]);
            router.refresh();
          } catch {
            // Uncaught, the error screen would replace the whole lesson page.
            toast.error(t('songAddFailed'));
          }
        });
      }}
    >
      <Plus size={11} strokeWidth={1.8} aria-hidden="true" /> {t('addSong')}
    </SongSelect>
  );
};
