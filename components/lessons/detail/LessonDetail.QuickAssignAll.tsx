'use client';

import { useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { bulkAssignSongsFromLesson } from '@/app/dashboard/lessons/actions';

/** Dashed "Szybko zadaj oba utwory z tej lekcji": homework for every song in the lesson. */
export const LessonQuickAssignAll = ({
  lessonId,
  studentId,
  songs,
}: {
  lessonId: string;
  studentId: string;
  songs: { id: string; title: string }[];
}) => {
  const t = useTranslations('Lessons');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const { failed } = await bulkAssignSongsFromLesson(lessonId, songs, studentId).catch(
            () => ({ failed: songs.length })
          );
          if (failed > 0) toast.error(t('quickAssignFailed', { count: failed }));
          router.refresh();
        })
      }
      className="mx-6 mb-4 mt-3 w-[calc(100%-3rem)] cursor-pointer rounded-[10px] border-[1.5px] border-dashed border-[var(--rule)] bg-transparent p-2.5 text-center text-[13px] text-[var(--ink-3)] transition-colors hover:text-[var(--ink)] disabled:cursor-wait disabled:opacity-60 max-md:min-h-11"
    >
      {t('quickAssignAll', { count: songs.length })}
    </button>
  );
};
