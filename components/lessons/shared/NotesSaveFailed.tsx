'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

/** A failed autosave of lesson or song notes, with the way to send the text again. */
export const NotesSaveFailed = ({ onRetry }: { onRetry: () => void }) => {
  const t = useTranslations('Lessons');

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      <p role="alert" className="m-0 text-xs text-[var(--danger)]">
        {t('notesSaveFailed')}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-11"
        // Keeps the focus in the field: leaving it would already save, and the
        // button would be gone before the click reached it.
        onMouseDown={(event) => event.preventDefault()}
        onClick={onRetry}
      >
        {t('notesRetry')}
      </Button>
    </div>
  );
};
