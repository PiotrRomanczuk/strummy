import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CHORD_QUIZ_SAVE_ERRORS } from '@/schemas/ChordQuizAttemptSchema';
import type { SubmitState } from './useQuizSave';

type Props = { submitState: SubmitState; submitError: string | null; onRetry: () => void };

/** Whether the round is stored; when it is not, why and a way to send it again. */
export function ChordQuizSaveStatus({ submitState, submitError, onRetry }: Props) {
  const t = useTranslations('Skills');
  const isError = submitState === 'error';
  const reason = CHORD_QUIZ_SAVE_ERRORS.find((code) => code === submitError);

  return (
    <div
      className={cn(
        'text-center',
        isError
          ? 'flex flex-col items-center gap-3 rounded-lg border border-[var(--danger)] px-4 py-3 text-sm text-[var(--danger)]'
          : 'text-xs text-[var(--ink-4)]'
      )}
    >
      <p role="status" aria-live="polite">
        {submitState === 'submitting' && t('resultsSaving')}
        {submitState === 'saved' && t('resultsSaved')}
        {isError && t(reason ? `resultsSaveError_${reason}` : 'resultsSaveError_save_failed')}
      </p>
      {isError && (
        <Button type="button" size="lg" onClick={onRetry}>
          {t('resultsSaveRetry')}
        </Button>
      )}
    </div>
  );
}
