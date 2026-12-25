'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { unlockNextTheoryChapter } from '@/app/dashboard/theory/progress-actions';
import type { AccessNotice } from './useCourseAccess';

/** "Unlock next" on a student's row: opens the next closed chapter ahead of the order. */
export function useChapterUnlock(courseId: string, setNotice: (notice: AccessNotice) => void) {
  const t = useTranslations('Theory');
  const router = useRouter();
  const [unlockingId, setUnlockingId] = useState<string | null>(null);

  async function unlock(profileId: string, name: string) {
    setUnlockingId(profileId);
    try {
      const result = await unlockNextTheoryChapter(courseId, profileId);
      if ('error' in result) {
        setNotice({ tone: 'error', text: t('accessUnlockError') });
      } else {
        const key = result.lessonId ? 'accessUnlocked' : 'accessUnlockNone';
        setNotice({ tone: 'ok', text: t(key, { name }) });
        router.refresh();
      }
    } catch {
      setNotice({ tone: 'error', text: t('accessUnlockError') });
    }
    setUnlockingId(null);
  }

  return { unlockingId, unlock };
}
