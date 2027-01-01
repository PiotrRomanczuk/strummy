'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  addSongToMyRepertoireAction,
  removeSongFromMyRepertoireAction,
} from '@/app/actions/repertoire';

import type { WantToLearnState } from '../WantToLearnButton';

type Props = { songId: string; state: WantToLearnState };

/**
 * The student's repertoire control in the song header (design v2 1b): "I want to learn" while the song is not
 * theirs yet; afterwards "✓ In your repertoire" with "Remove" when they may still undo it. The server tells the
 * state; after a change the page refreshes to get the new one (and the song-card button that comes with it).
 */
export const SongHeroWantToLearn = ({ songId, state }: Props) => {
  const t = useTranslations('Songs');
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (action: (id: string) => Promise<{ error: string } | object>) => {
    setError(null);
    startTransition(async () => {
      const result = await action(songId);
      if ('error' in result) setError(result.error);
      else router.refresh();
    });
  };

  if (state.kind === 'absent') {
    return (
      <>
        <Button loading={isPending} onClick={() => run(addSongToMyRepertoireAction)}>
          {t('wantToLearnAdd')}
        </Button>
        {error && (
          <span role="alert" className="text-xs text-[var(--danger)]">
            {error}
          </span>
        )}
      </>
    );
  }

  return (
    <>
      <span className="text-[13px] font-medium text-[var(--success)]">
        ✓ {t('wantToLearnInRepertoire')}
      </span>
      {state.kind === 'added-removable' && (
        <Button
          variant="ghost"
          size="sm"
          loading={isPending}
          onClick={() => run(removeSongFromMyRepertoireAction)}
        >
          {t('wantToLearnRemove')}
        </Button>
      )}
      {error && (
        <span role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </span>
      )}
    </>
  );
};
