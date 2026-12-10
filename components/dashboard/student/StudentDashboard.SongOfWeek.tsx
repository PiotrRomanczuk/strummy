import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { getCurrentSongOfTheWeek } from '@/app/actions/song-of-the-week';
import { Card } from '@/components/ui/card';

import { AddSotwToRepertoireButton } from '../AddSotwToRepertoireButton';

/** "Song of the week": the teacher's weekly pick, with a one-tap add to the repertoire. */
export async function StudentSongOfWeekCard() {
  const sotw = await getCurrentSongOfTheWeek();
  if (!sotw) return null;
  const t = await getTranslations('Dashboard');

  return (
    <Card className="gap-0 p-4">
      <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
        {t('songOfTheWeek')}
      </div>
      <Link
        href={`/dashboard/songs/${sotw.song_id}`}
        className="mt-2 block text-inherit no-underline"
      >
        <div className="font-[family-name:var(--serif)] text-[18px] italic">{sotw.song.title}</div>
        {sotw.song.author && (
          <div className="text-[12.5px] text-[var(--ink-3)]">{sotw.song.author}</div>
        )}
      </Link>
      {sotw.teacher_message && (
        <div className="mt-2.5 border-l-2 border-[var(--gold)] pl-3 font-[family-name:var(--serif)] text-[13px] leading-[1.5] text-[var(--ink-2)] italic">
          &ldquo;{sotw.teacher_message}&rdquo;
        </div>
      )}
      <div className="mt-3">
        <AddSotwToRepertoireButton />
      </div>
    </Card>
  );
}
