import { getTranslations } from 'next-intl/server';

import { parseChordsColumn } from '@/lib/music-theory/chord-parser';
import type { ChordShape } from '@/lib/music-theory/chord-shape';
import { analyzeHarmony } from '@/lib/music-theory/harmony-analysis';
import type { Song, SongSection } from '@/components/songs/types';
import type {
  RelatedSongRow,
  SongLearner,
  SongUsageStats,
  ViewerSongEntry,
} from '@/lib/services/song-detail-queries';
import type { StudentPickerOption } from '@/components/users/student-picker/StudentPicker';

import EmptyState from '@/components/shared/EmptyState';
import { SongChordsCard } from './SongChordsCard';
import { SongChordSourcesCard } from './SongChordSourcesCard';
import { SongHarmonyCard } from './SongHarmonyCard';
import { SongLyricsCard } from './SongLyricsCard';
import { SongNotesCard } from './SongNotesCard';
import { SongTabsCard } from './SongTabsCard';
import { SongMapCard } from './SongMapCard';
import { SongTechniquesCard } from './SongTechniquesCard';
import { SongExercisesCard } from './SongExercisesCard';
import { SongTranscriptionCard } from './SongTranscriptionCard';
import { SongResourcesCard } from './SongResourcesCard';
import ProductionTab from '@/components/songs/production/ProductionTab';
import { SongDetailContentTabs } from './SongDetail.ContentTabs';
import { SongHero } from './song-hero/SongHero';
import type { WantToLearnState } from './WantToLearnButton';
import { SongSections } from './SongSections';
import { SongAudioPlayer } from './SongAudioPlayer';
import { AdminCards, type SongAdminData } from './SongSidebar.AdminCards';
import {
  LearnersCard,
  QuickAssignCard,
  RelatedCard,
  UsageCard,
  YourProgressCard,
} from './SongSidebar';

type Props = {
  song: Song;
  stats: SongUsageStats;
  learners: SongLearner[];
  related: RelatedSongRow[];
  sections: SongSection[];
  /** Teacher/admin only — roster for the Quick Assign sidebar widget. */
  students?: StudentPickerOption[];
  /** The viewer's own repertoire row for this song, if they have one. */
  viewerEntry?: ViewerSongEntry | null;
  /** Student viewers may mark the song "want to learn"; parents may not. */
  canPickToLearn?: boolean;
  /** Teacher/admin only — gates the Production tab. Students never see it. */
  canSeeProduction: boolean;
  /** Teacher/admin only — shows the "Edit song" link in the hero. */
  canEdit?: boolean;
  /** Staff, or a student whose teacher turned the feature on. */
  canSeeHarmony?: boolean;
  /** A chord-map student's shapes new in this song; null hides the line. */
  newShapes?: ChordShape[] | null;
  /** Admin only — data-quality score and, on the owner's Mac, the song in the Lab. */
  admin?: SongAdminData | null;
};

const upperCaseChordRoots = (chords: string | null | undefined): string => {
  if (!chords) return '';
  return chords.replace(/(^|[,\s{])([a-g])/g, (_, sep, c) => `${sep}${c.toUpperCase()}`);
};

const chordTokensFromSong = (song: Song): string[] => {
  const parsed = parseChordsColumn(upperCaseChordRoots(song.chords));
  const seen = new Set<string>();
  const tokens: string[] = [];
  for (const c of parsed) {
    if (seen.has(c.raw)) continue;
    seen.add(c.raw);
    tokens.push(c.raw);
  }
  return tokens;
};

const wantToLearnState = (entry: ViewerSongEntry | null): WantToLearnState => {
  if (!entry) return { kind: 'absent' };
  return entry.isRemovable ? { kind: 'added-removable' } : { kind: 'added-locked' };
};

const harmonyOfSong = (song: Song) =>
  analyzeHarmony({
    chords: upperCaseChordRoots(song.chords),
    lyricsWithChords: song.lyrics_with_chords,
    storedKey: song.key,
    capoFret: song.capo_fret,
  });

export const SongDetail = async ({
  song,
  stats,
  learners,
  related,
  sections,
  students = [],
  viewerEntry = null,
  canPickToLearn = false,
  canSeeProduction,
  canEdit = false,
  canSeeHarmony = false,
  newShapes = null,
  admin = null,
}: Props) => {
  const t = await getTranslations('Songs');
  const d = await getTranslations('Songs.detailPage');
  const chordTokens = chordTokensFromSong(song);

  // Students get their own progress, not studio analytics phrased for staff.
  const isStaffViewer = canSeeProduction;

  const chordsAndStructure = (
    <>
      <SongChordsCard
        title={song.title ?? t('thisSongFallback')}
        chordTokens={chordTokens}
        newShapes={newShapes}
        songId={song.id}
        emptyFor={canEdit ? 'editor' : canPickToLearn ? 'student' : 'other'}
      />
      {canSeeHarmony && <SongHarmonyCard analysis={harmonyOfSong(song)} />}
      <SongTechniquesCard songId={song.id} />
      {canSeeProduction && <SongChordSourcesCard songId={song.id} />}
      {canSeeProduction && <SongTranscriptionCard songId={song.id} />}
      {canSeeProduction && <SongMapCard songId={song.id} canEdit={canEdit} />}
      {canSeeProduction && <SongSections songId={song.id} sections={sections} canEdit={canEdit} />}
    </>
  );

  const hasText = !!song.lyrics_with_chords?.trim() || !!song.notes?.trim();
  const lyrics = hasText ? (
    <>
      <SongLyricsCard lyrics={song.lyrics_with_chords} />
      <SongNotesCard notes={song.notes} />
    </>
  ) : (
    <EmptyState
      variant="card"
      title={d('noLyrics')}
      action={
        canEdit ? { label: t('editSongLink'), href: `/dashboard/songs/${song.id}/edit` } : undefined
      }
    />
  );

  const overview = (
    <div className="ui-grid-hero mt-6 px-4 md:px-8">
      <div className="flex min-w-0 flex-col gap-5">
        <SongAudioPlayer audioFiles={song.audio_files} />
        <SongDetailContentTabs
          chords={chordsAndStructure}
          lyrics={lyrics}
          tabs={song.tab_notation?.trim() ? <SongTabsCard tabs={song.tab_notation} /> : undefined}
          production={canSeeProduction ? <ProductionTab songId={song.id} /> : undefined}
        />
      </div>
      <div className="flex flex-col gap-5">
        {isStaffViewer ? (
          <>
            <UsageCard stats={stats} />
            <QuickAssignCard songId={song.id} students={students} />
            <LearnersCard learners={learners} total={stats.learning} />
            <SongExercisesCard songId={song.id} />
          </>
        ) : (
          <YourProgressCard entry={viewerEntry} canPick={canPickToLearn} />
        )}
        {admin && <AdminCards {...admin} songId={song.id} />}
        <RelatedCard related={related} />
        <SongResourcesCard
          ultimateGuitarLink={song.ultimate_guitar_link}
          youtubeUrl={song.youtube_url}
          spotifyLinkUrl={song.spotify_link_url}
          tiktokShortUrl={song.tiktok_short_url}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-full bg-[var(--ivory)] pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-[60px] text-[13px] leading-[1.4] text-[var(--ink)]">
      <SongHero
        song={song}
        canEdit={canEdit}
        canOpenCard={canSeeProduction || viewerEntry !== null}
        studentCount={isStaffViewer ? stats.assignedTo : undefined}
        wantToLearn={canPickToLearn ? wantToLearnState(viewerEntry) : undefined}
        canSetSongOfTheWeek={admin !== null}
      />

      {overview}
    </div>
  );
};
