'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import {
  addSongToMyRepertoireAction,
  removeSongFromMyRepertoireAction,
} from '@/app/actions/repertoire';
import { Button } from '@/components/ui/button';

export type WantToLearnState =
  /** Not in the viewer's repertoire — offer to add. */
  | { kind: 'absent' }
  /** In the repertoire and the viewer may undo their own untouched pick. */
  | { kind: 'added-removable' }
  /** In the repertoire but locked: teacher-assigned, started, or practised. */
  | { kind: 'added-locked' };

type Props = {
  songId: string;
  initial: WantToLearnState;
  /** `compact` is the library-row variant; `full` is the song-page card. */
  variant?: 'full' | 'compact';
};

const InRepertoire = ({ label }: { label: string }) => (
  <span className="text-[13px] font-medium whitespace-nowrap text-[var(--success)]">
    <span aria-hidden="true">✓</span> {label}
  </span>
);

/**
 * Student control for marking a library song "want to learn" (design v2 1b):
 * "Want to learn" → "Saving…" → "✓ In your repertoire", with a fixed error line
 * under the control when the action is refused.
 *
 * Adding creates a `to_learn` repertoire row via a SECURITY DEFINER RPC —
 * students hold no INSERT policy on the table. Removing is offered only while
 * the RPC would actually allow it (own pick, still `to_learn`, no practice);
 * `added-locked` renders as a link to the song page, not a button, so the
 * student is never shown an action that would come back refused.
 */
export const WantToLearnButton = ({ songId, initial, variant = 'full' }: Props) => {
  const t = useTranslations('Songs');
  const [state, setState] = useState<WantToLearnState>(initial);
  const [isPending, startTransition] = useTransition();
  const [hasError, setHasError] = useState(false);

  const run = (fn: () => Promise<{ error: string } | object>, next: WantToLearnState) => {
    if (isPending) return;
    setHasError(false);
    startTransition(async () => {
      const result = await fn();
      if ('error' in result) {
        // The raw server message is for logs; the student gets one fixed line.
        setHasError(true);
        return;
      }
      setState(next);
    });
  };

  // The list only knows the song is in the repertoire, not whether it can be
  // removed (#3751): link to the song page and say when removal is possible.
  if (state.kind === 'added-locked')
    return (
      <Link
        href={`/dashboard/songs/${songId}`}
        title={t('wantToLearnLockedHint')}
        aria-label={`${t('wantToLearnInRepertoire')}. ${t('wantToLearnLockedHint')}`}
        className="rounded-sm hover:underline"
      >
        <InRepertoire label={t('wantToLearnInRepertoire')} />
      </Link>
    );

  const isAdded = state.kind === 'added-removable';
  const size = variant === 'compact' ? 'sm' : 'default';

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-2">
        {isAdded && <InRepertoire label={t('wantToLearnInRepertoire')} />}
        <Button
          type="button"
          variant={isAdded ? 'ghost' : 'secondary'}
          size={size}
          loading={isPending}
          onClick={() =>
            isAdded
              ? run(() => removeSongFromMyRepertoireAction(songId), { kind: 'absent' })
              : run(() => addSongToMyRepertoireAction(songId), { kind: 'added-removable' })
          }
        >
          {isPending
            ? t('wantToLearnPending')
            : isAdded
              ? t('wantToLearnRemove')
              : t('wantToLearnAdd')}
        </Button>
      </span>
      {hasError && (
        <span role="status" className="text-xs text-[var(--danger)]">
          {t('listV2.wantToLearnError')}
        </span>
      )}
    </span>
  );
};
