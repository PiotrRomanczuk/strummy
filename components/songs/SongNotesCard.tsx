import { getTranslations } from 'next-intl/server';

import { Card, CardHeader } from './SongPrimitives';

type Props = {
  notes: string | null | undefined;
  /** The notes of an exercise say how to practise it, and the heading says so. */
  isHint?: boolean;
};

/**
 * The song's free-text `notes` column (capo hints, BPM, arrangement remarks —
 * also filled by the WhatsApp importer). Previously stored but never displayed.
 * Visible to every role. Returns null when no notes are on file.
 */
export const SongNotesCard = async ({ notes, isHint = false }: Props) => {
  const text = notes?.trim();
  if (!text) return null;

  const t = await getTranslations('Songs');

  return (
    <Card>
      <CardHeader
        eyebrow={t(isHint ? 'hintEyebrow' : 'notesEyebrow')}
        title={t(isHint ? 'hintTitle' : 'notesTitle')}
      />
      <div className="flex flex-col gap-2 whitespace-pre-wrap px-5 pb-[22px] font-serif text-[15px] italic leading-normal text-[var(--ink-2)] md:px-6">
        {isHint ? text.split(/\n+/).map((line, index) => <p key={index}>{line}</p>) : text}
      </div>
    </Card>
  );
};
