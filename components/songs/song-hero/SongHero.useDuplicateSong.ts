'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { duplicateSongAction } from '@/app/actions/songs';

/** Duplicates the song and says so: "Duplicated. Open the copy" — the page stays where it is. */
export const useDuplicateSong = (songId: string) => {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  const router = useRouter();
  const [isDuplicating, setIsDuplicating] = useState(false);

  const duplicate = async () => {
    setIsDuplicating(true);
    // A lost connection rejects the call: the same message as a refusal, so the button unlocks.
    const result = await duplicateSongAction(songId).catch(() => null);
    setIsDuplicating(false);

    if (!result?.success || !result.id) {
      toast.error(t('duplicateSongError'));
      return;
    }

    const copyHref = `/dashboard/songs/${result.id}`;
    toast.success(d('duplicated'), {
      action: { label: d('openCopy'), onClick: () => router.push(copyHref) },
    });
  };

  return { isDuplicating, duplicate };
};
