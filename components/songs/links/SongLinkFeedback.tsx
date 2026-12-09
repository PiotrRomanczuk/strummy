'use client';

import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import type { NoRecordingKind } from '@/schemas/SongLinkSchema';

export type SongLinkNotice =
  { kind: 'linked'; title: string } | { kind: 'filed'; title: string; category: NoRecordingKind };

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

/** The confirmation bar: what was saved, or which category the entry went to. */
export function SongLinkFeedbackBar() {
  const t = useTranslations('Songs');
  const notice = useContext(StateContext);
  const notify = useContext(NoticeContext);
  if (!notice) return null;

  const message =
    notice.kind === 'linked'
      ? t('songLinks.savedLink', { title: notice.title })
      : t('songLinks.savedCategory', {
          title: notice.title,
          category: t(`songLinks.category.${notice.category}`),
        });

  return (
    <FormAlert
      type={notice.kind === 'linked' ? 'success' : 'info'}
      message={message}
      dismissable
      onDismiss={() => notify(null)}
    />
  );
}
