import { useFormatter, useTranslations } from 'next-intl';

import type { SongRequestWithStudent } from '@/schemas/SongRequestSchema';

/** What was asked for: title, artist, who asked and when (in the viewer's locale), the link and the note. */
export const SongRequestDetails = ({ request }: { request: SongRequestWithStudent }) => {
  const t = useTranslations('Songs');
  const format = useFormatter();

  return (
    <div className="min-w-0 space-y-1">
      <h2 className="font-[family-name:var(--serif)] text-[20px] leading-tight text-[var(--ink)]">
        {request.title}
      </h2>
      {request.artist && (
        <div className="text-[13px] text-[var(--ink-3)]">
          {t('requestByArtist', { artist: request.artist })}
        </div>
      )}
      <div className="text-[13px] text-[var(--ink-4)]">
        {t('requestedBy')}{' '}
        <span className="text-[var(--ink-2)]">
          {request.student?.full_name || t('requestUnknownStudent')}
        </span>
        {' · '}
        {format.dateTime(new Date(request.created_at), { dateStyle: 'long' })}
      </div>
      {request.url && (
        <a
          href={request.url}
          target="_blank"
          rel="noreferrer"
          className="block max-w-md truncate text-[13px] text-[var(--ink-2)] underline underline-offset-2 hover:text-[var(--ink)]"
        >
          {request.url}
        </a>
      )}
      {request.notes && (
        <p className="pt-1 text-[13px] italic text-[var(--ink-2)]">
          {t('songRequests.note', { note: request.notes })}
        </p>
      )}
    </div>
  );
};
