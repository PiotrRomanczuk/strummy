'use client';

import {
  createContext,
  useCallback,
  useContext,
  useState,
  useTransition,
  type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import { undoSongLinkChange } from '@/app/actions/song-links';
import { Button } from '@/components/ui/button';
import type { NoRecordingKind, SongLinkUndo } from '@/schemas/SongLinkSchema';

export type SongLinkNotice = { title: string; undo?: SongLinkUndo } & (
  { kind: 'linked' } | { kind: 'filed'; category: NoRecordingKind }
);

type Notify = (notice: SongLinkNotice | null) => void;

const NoticeContext = createContext<Notify>(() => {});

const StateContext = createContext<SongLinkNotice | null>(null);

/**
 * Keeps the last confirmation above the queue. The row that was just resolved leaves the list, so the
 * message cannot live in the row's own form: it would disappear together with it.
 */
export function SongLinkFeedbackProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<SongLinkNotice | null>(null);
  const notify = useCallback<Notify>((next) => setNotice(next), []);

  return (
    <NoticeContext.Provider value={notify}>
      <StateContext.Provider value={notice}>{children}</StateContext.Provider>
    </NoticeContext.Provider>
  );
}

export const useSongLinkNotify = (): Notify => useContext(NoticeContext);

/** The confirmation bar: what was saved, or which category the entry went to, with a way back. */
export function SongLinkFeedbackBar() {
  const t = useTranslations('Songs');
  const notice = useContext(StateContext);
  const notify = useContext(NoticeContext);
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  if (!notice) return null;

  const message =
    notice.kind === 'linked'
      ? t('songLinks.savedLink', { title: notice.title })
      : t('songLinks.savedCategory', {
          title: notice.title,
          category: t(`songLinks.category.${notice.category}`),
        });

  const undo = (change: SongLinkUndo) =>
    startTransition(async () => {
      const result = await undoSongLinkChange(change);
      setFailed(!result.success);
      if (result.success) notify(null);
    });

  return (
    <div className="space-y-2">
      <FormAlert
        type={notice.kind === 'linked' ? 'success' : 'info'}
        message={message}
        dismissable
        onDismiss={() => notify(null)}
      />
      {notice.undo && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          loading={isPending}
          onClick={() => undo(notice.undo as SongLinkUndo)}
        >
          {t('songLinks.undo')}
        </Button>
      )}
      {failed && (
        <p role="alert" className="text-[12px] text-[var(--danger)]">
          {t('songLinks.undoFailed')}
        </p>
      )}
    </div>
  );
}
