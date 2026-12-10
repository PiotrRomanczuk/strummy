'use client';

import { useTranslations } from 'next-intl';

import { SongFormCompletionTracker } from './SongForm.CompletionTracker';
import { SongFormPreview } from './SongForm.Preview';
import type { SongFormState } from './useSongFormState';

/** Right rail: one card with the live preview and the completion list. */
export const SongFormAside = ({ form }: { form: SongFormState }) => {
  const t = useTranslations('Songs');
  const { values: v, counts } = form;
  return (
    <aside className="ui-song-aside self-start max-md:hidden md:sticky md:top-0">
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-2 font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
          {t('formPreviewTitle')}
        </div>
        <SongFormPreview
          title={v.title}
          author={v.author}
          level={v.level}
          keyName={v.key}
          capoFret={v.capoFret}
          tempo={v.tempo}
          chords={v.chords}
          coverImageUrl={v.coverImageUrl}
        />
        <SongFormCompletionTracker counts={counts} />
      </div>
    </aside>
  );
};
