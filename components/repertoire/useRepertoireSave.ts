'use client';

import { useCallback, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { updateRepertoireEntryAction } from '@/app/actions/repertoire';

/**
 * Saves a repertoire entry's notes + difficulty. A failure only sets `hasError`
 * (the editor shows a fixed Polish sentence); the server text is never shown.
 */
export const useRepertoireSave = (entryId: string, onSaved: () => void) => {
  const t = useTranslations('Repertoire');
  const router = useRouter();
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const save = useCallback(
    (notes: string, difficulty: number | '') => {
      setHasError(false);
      startTransition(async () => {
        // A lost connection rejects the call: left unhandled it replaces the whole page.
        const result = await updateRepertoireEntryAction(entryId, {
          student_notes: notes.trim() || null,
          difficulty_rating: difficulty === '' ? null : Number(difficulty),
        }).catch(() => null);
        if (!result || 'error' in result) {
          setHasError(true);
          return;
        }
        toast.success(t('savedToast'));
        onSaved();
        router.refresh();
      });
    },
    [entryId, onSaved, router, t]
  );

  return { save, hasError, isPending };
};
