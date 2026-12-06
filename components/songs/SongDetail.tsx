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
import { SongHero } from './SongHero';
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
  const chordTokens = chordTokensFromSong(song);

  // Students get their own progress, not studio analytics phrased for staff.
  const isStaffViewer = canSeeProduction;

  const chordsAndStructure = (
    <>
      <SongChordsCard
        title={song.title ?? t('thisSongFallback')}
        chordTokens={chordTokens}
        newShapes={newShapes}
      />
      {canSeeHarmony && <SongHarmonyCard analysis={harmonyOfSong(song)} />}
      <SongTechniquesCard songId={song.id} />
      {canSeeProduction && <SongChordSourcesCard songId={song.id} />}
      {canSeeProduction && <SongTranscriptionCard songId={song.id} />}
      {canSeeProduction && <SongMapCard songId={song.id} />}
      {canSeeProduction && <SongSections songId={song.id} sections={sections} canEdit={canEdit} />}
    </>
  );

  const lyrics = (
    <>
      <SongLyricsCard lyrics={song.lyrics_with_chords} />
      <SongNotesCard notes={song.notes} />
    </>
  );

  const overview = (
    <div className="ui-grid-hero" style={{ padding: '0 32px', marginTop: 24 }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
        <SongAudioPlayer audioFiles={song.audio_files} />
        <SongDetailContentTabs
          chords={chordsAndStructure}
          lyrics={lyrics}
          tabs={song.tab_notation?.trim() ? <SongTabsCard tabs={song.tab_notation} /> : undefined}
          production={canSeeProduction ? <ProductionTab songId={song.id} /> : undefined}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {isStaffViewer ? (
          <>
            <UsageCard stats={stats} />
            <QuickAssignCard songId={song.id} students={students} />
            <LearnersCard learners={learners} />
            <SongExercisesCard songId={song.id} />
          </>
        ) : (
          <YourProgressCard entry={viewerEntry} songId={song.id} canPick={canPickToLearn} />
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
    <div
      style={{
        background: 'var(--ivory)',
        color: 'var(--ink)',
        fontSize: 13,
        lineHeight: 1.4,
        minHeight: '100%',
        padding: '0 0 60px',
      }}
    >
      <SongHero
        song={song}
        chordTokens={chordTokens}
        canEdit={canEdit}
        canOpenCard={canSeeProduction || viewerEntry !== null}
        canSetSongOfTheWeek={admin !== null}
      />

      {overview}
    </div>
  );
};
