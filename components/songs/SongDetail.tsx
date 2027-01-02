import { getTranslations } from 'next-intl/server';

import { SHOW_SONG_EXTRAS } from '@/lib/config/features';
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
import { NO_RECORDING_CATEGORIES } from '@/schemas/SongLinkSchema';

import EmptyState from '@/components/shared/EmptyState';
import { SongChordsCard, type ChordsEmptyFor } from './SongChordsCard';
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
import { SongRecordingsCard } from './recordings/SongRecordingsCard';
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
  /** Whose recordings the viewer may remove: their own. */
  viewerProfileId?: string | null;
  /** The viewer's own repertoire row for this song, if they have one. */
  viewerEntry?: ViewerSongEntry | null;
  /** Student viewers may mark the song "want to learn"; parents may not. */
  canPickToLearn?: boolean;
  /** Teacher/admin only — gates the Production tab. Students never see it. */
  canSeeProduction: boolean;
  /** The teacher who added the song, or an admin: edit, sections, delete. */
  canEdit?: boolean;
  /** Staff, or a student whose teacher turned the feature on. */
  canSeeHarmony?: boolean;
  /** A chord-map student's shapes new in this song; null hides the line. */
  newShapes?: ChordShape[] | null;
  /** Admin only — data-quality score and, on the owner's Mac, the song in the Lab. */
  admin?: SongAdminData | null;
};

/** The song's chords by their English names, each once. */
const chordTokensFromSong = (song: Song): string[] => [
  ...new Set(parseChordsColumn(song.chords).map((chord) => chord.raw)),
];

const wantToLearnState = (entry: ViewerSongEntry | null): WantToLearnState => {
  if (!entry) return { kind: 'absent' };
  return entry.isRemovable ? { kind: 'added-removable' } : { kind: 'added-locked' };
};

const chordsEmptyFor = (canEdit: boolean, isStaff: boolean, canPick: boolean): ChordsEmptyFor => {
  if (canEdit) return 'editor';
  if (isStaff) return 'reader';
  return canPick ? 'student' : 'other';
};

const harmonyOfSong = (song: Song) =>
  analyzeHarmony({
    chords: song.chords,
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
  viewerProfileId = null,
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
  const canSeeStaffExtras = SHOW_SONG_EXTRAS && isStaffViewer;

  const chordsAndStructure = (
    <>
      <SongChordsCard
        title={song.title ?? t('thisSongFallback')}
        chordTokens={chordTokens}
        newShapes={newShapes}
        songId={song.id}
        emptyFor={chordsEmptyFor(canEdit, isStaffViewer, canPickToLearn)}
      />
      {SHOW_SONG_EXTRAS && canSeeHarmony && <SongHarmonyCard analysis={harmonyOfSong(song)} />}
      {SHOW_SONG_EXTRAS && <SongTechniquesCard songId={song.id} />}
      {canSeeStaffExtras && <SongChordSourcesCard songId={song.id} canEdit={canEdit} />}
      {canSeeStaffExtras && <SongTranscriptionCard songId={song.id} />}
      {canSeeStaffExtras && <SongMapCard songId={song.id} canEdit={canEdit} />}
      {canSeeProduction && <SongSections songId={song.id} sections={sections} canEdit={canEdit} />}
    </>
  );

  const hasTab = !!song.tab_notation?.trim();
  // An exercise is its tab: the page opens on it, with the hint on how to practise above.
  const isExercise = hasTab && song.category === NO_RECORDING_CATEGORIES.exercise;
  const hasLyrics = !!song.lyrics_with_chords?.trim();
  const hasText = hasLyrics || !!song.notes?.trim();
  const words = hasText ? (
    <>
      <SongLyricsCard lyrics={song.lyrics_with_chords} />
      {!isExercise && <SongNotesCard notes={song.notes} />}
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
          lyrics={isExercise && !hasLyrics ? undefined : words}
          tabs={
            hasTab ? (
              <>
                {isExercise && <SongNotesCard notes={song.notes} isHint />}
                <SongTabsCard tabs={song.tab_notation} />
              </>
            ) : undefined
          }
          production={canSeeStaffExtras ? <ProductionTab songId={song.id} /> : undefined}
          defaultTab={isExercise ? 'tabs' : 'chords'}
        />
      </div>
      <div className="flex flex-col gap-5">
        <SongRecordingsCard
          songId={song.id}
          canEdit={isStaffViewer}
          isAdmin={admin !== null}
          viewerProfileId={viewerProfileId}
        />
        {isStaffViewer ? (
          <>
            {SHOW_SONG_EXTRAS && <UsageCard stats={stats} />}
            <QuickAssignCard songId={song.id} students={students} />
            <LearnersCard learners={learners} total={stats.learning} />
            {SHOW_SONG_EXTRAS && <SongExercisesCard songId={song.id} />}
          </>
        ) : (
          <YourProgressCard entry={viewerEntry} canPick={canPickToLearn} />
        )}
        {admin && <AdminCards {...admin} songId={song.id} />}
        {SHOW_SONG_EXTRAS && <RelatedCard related={related} />}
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
        canCopy={isStaffViewer}
        canOpenCard={SHOW_SONG_EXTRAS && (canSeeProduction || viewerEntry !== null)}
        studentCount={isStaffViewer ? stats.assignedTo : undefined}
        wantToLearn={canPickToLearn ? wantToLearnState(viewerEntry) : undefined}
        canSetSongOfTheWeek={admin !== null}
      />

      {overview}
    </div>
  );
};
