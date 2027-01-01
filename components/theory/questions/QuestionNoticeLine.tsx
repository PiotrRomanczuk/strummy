import { cn } from '@/lib/utils';
import type { QuestionNotice } from './theory-questions.types';

/** The result of the last send or save, announced to screen readers. */
export function QuestionNoticeLine({ notice }: { notice: QuestionNotice | null }) {
  return (
    <div role="status" aria-live="polite">
      {notice && (
        <p
          className={cn('text-[13px]', notice.tone === 'ok' ? 'text-success' : 'text-destructive')}
        >
          {notice.text}
        </p>
      )}
    </div>
  );
}
