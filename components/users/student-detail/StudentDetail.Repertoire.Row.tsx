'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ToneBadge, type Tone } from '@/components/shared/ToneBadge';
import { STAGES, stageLabelKey, type StageKey } from '@/components/songs/SongPrimitives';
import type { StudentRepertoireRow } from '@/lib/services/student-detail-queries';
import { cn } from '@/lib/utils';
import { updateRepertoireEntryAction } from '@/app/actions/repertoire';
import { formatMinutes } from './student-detail.shared';
import { RemoveFromRepertoire } from './StudentDetail.Repertoire.Remove';
import { TAB_ROW_CLASS } from './StudentDetail.Section';

/** Static class names so Tailwind sees them; same colours as `STAGE_COLOR`. */
const STAGE_TEXT: Record<StageKey, string> = {
  to_learn: 'text-[var(--ink-4)]',
  started: 'text-[var(--info)]',
  remembered: 'text-[var(--warn)]',
  with_author: 'text-[var(--ink-2)]',
  mastered: 'text-[var(--success)]',
};

const STAGE_TONE: Record<StageKey, Tone> = {
  to_learn: 'neutral',
  started: 'info',
  remembered: 'gold',
  with_author: 'info',
  mastered: 'success',
};

const isStage = (status: string): status is StageKey => STAGES.some((s) => s.key === status);

const TitleBlock = ({ row, className }: { row: StudentRepertoireRow; className?: string }) => {
  const t = useTranslations('Users');
  const meta = [row.songAuthor, formatMinutes(row.totalPracticeMinutes)]
    .filter(Boolean)
    .join(' · ');
  return (
    <Link
      href={`/dashboard/songs/${row.songId}`}
      className={cn('min-w-0 flex-1 text-inherit no-underline', className)}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <span className="min-w-0 truncate font-[family-name:var(--serif)] text-[15px] italic text-[var(--ink)]">
          {row.songTitle}
        </span>
        {/* Provenance: the student chose this one rather than being assigned it. */}
        {row.addedByStudent && (
          <span data-testid="student-picked-badge">
            <ToneBadge tone="gold">{t('repertoireStudentPicked')}</ToneBadge>
          </span>
        )}
      </div>
      <div className="mt-0.5 truncate text-[13px] text-[var(--ink-4)]">{meta}</div>
    </Link>
  );
};

/** Student's view: the stage is a badge, nothing to change. */
export const ReadOnlyRow = ({ row }: { row: StudentRepertoireRow }) => {
  const t = useTranslations('Songs');
  const stage = isStage(row.status) ? row.status : null;
  return (
    <div className={TAB_ROW_CLASS}>
      <TitleBlock row={row} />
      <ToneBadge tone={stage ? STAGE_TONE[stage] : 'neutral'}>
        {stage ? t(stageLabelKey(stage)) : row.status}
      </ToneBadge>
    </div>
  );
};

type StageSelectProps = {
  row: StudentRepertoireRow;
  status: string;
  isPending: boolean;
  onChange: (status: string) => void;
};

const StageSelect = ({ row, status, isPending, onChange }: StageSelectProps) => {
  const t = useTranslations('Songs');
  return (
    <Select value={status} onValueChange={onChange} disabled={isPending}>
      <SelectTrigger
        size="sm"
        aria-label={t('statusForSong', { title: row.songTitle })}
        className={cn(
          'max-w-[9.5rem] shrink-0 text-[13px]',
          isStage(status) ? STAGE_TEXT[status] : 'text-[var(--ink-4)]',
          isPending && 'cursor-wait'
        )}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STAGES.map((stage) => (
          <SelectItem key={stage.key} value={stage.key}>
            {t(stageLabelKey(stage.key))}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};

/**
 * Staff view: a stage select and a remove button, under the title on a phone. A
 * failed save rolls back; its error, like a failed removal, shows under the row.
 */
export const EditableRow = ({ row }: { row: StudentRepertoireRow }) => {
  const router = useRouter();
  const t = useTranslations('Users');
  const [status, setStatus] = useState(row.status);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleChange = (newStatus: string) => {
    const previousStatus = status;
    setStatus(newStatus);
    setError(null);

    startTransition(async () => {
      // A lost connection rejects the call: left unhandled it replaces the whole page.
      const result = await updateRepertoireEntryAction(row.id, {
        current_status: newStatus,
      }).catch(() => ({ error: 'save_failed' as const }));
      if ('error' in result) {
        setStatus(previousStatus);
        setError(t(`repertoireError_${result.error}`));
        return;
      }
      router.refresh();
    });
  };

  return (
    <div className="border-b border-[var(--rule)] last:border-b-0">
      <div className={cn(TAB_ROW_CLASS, 'border-b-0 max-md:flex-wrap max-md:gap-y-1')}>
        <TitleBlock row={row} className="max-md:basis-full" />
        <StageSelect row={row} status={status} isPending={isPending} onChange={handleChange} />
        <div className="max-md:ml-auto">
          <RemoveFromRepertoire row={row} onError={setError} />
        </div>
      </div>
      {error && (
        <p role="alert" className="m-0 px-4 pb-3 text-[13px] text-[var(--danger)] md:px-5">
          {error}
        </p>
      )}
    </div>
  );
};
