import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { getFormatter, getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';
import type { NumberedRecording } from '@/lib/songs/recording-path/recording-path.types';
import { recordingEmbed } from '@/schemas/SongRecordingSchema';

export const PATH_LIST =
  'divide-y divide-border overflow-hidden rounded-xl border border-border bg-card';
export const PATH_ROW = 'flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5';
export const PATH_HEADING = 'mb-2 font-serif text-xl font-normal tracking-[-0.01em]';

type SongNameProps = { title: string; note: string | null; songId: string | null };

/** The title over a note; a link to the song's page, where a recording is removed, once the song is there. */
export const SongName = ({ title, note, songId }: SongNameProps) => {
  const look = 'flex min-w-0 flex-1 basis-40 flex-col justify-center max-md:min-h-11';
  const text = (
    <>
      <span className="font-medium">{title}</span>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </>
  );
  if (!songId) return <div className={look}>{text}</div>;
  return (
    <Link href={`/dashboard/songs/${songId}`} className={`${look} hover:underline`}>
      {text}
    </Link>
  );
};

type RecordingLinkProps = { recording: NumberedRecording; songTitle: string };

/** "Whole song · Jan 5", or "Hard part 2 · Jan 5" when the song has several: opens the video on its own site. */
export const RecordingLink = async ({ recording, songTitle }: RecordingLinkProps) => {
  const [t, format] = await Promise.all([getTranslations('SongRecordings'), getFormatter()]);
  const date = format.dateTime(new Date(recording.createdAt), {
    day: 'numeric',
    month: 'short',
    timeZone: 'Europe/Warsaw',
  });
  const kind = [t(`kinds.${recording.kind}`), recording.number].filter(Boolean).join(' ');
  const label = `${kind} · ${date}`;
  const site = recordingEmbed(recording.url) ? 'YouTube' : 'TikTok';
  return (
    <Button asChild variant="ghost" size="sm">
      <a
        href={recording.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={t('openNamed', { site, name: `${songTitle}, ${label}` })}
      >
        {label}
        <ExternalLink className="size-3.5" aria-hidden="true" />
      </a>
    </Button>
  );
};
