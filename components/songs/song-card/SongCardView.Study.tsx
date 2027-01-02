'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';

import type { SongCard } from '@/lib/music-theory/song-card';
import type { CardPosition } from '@/lib/music-theory/song-card-clock';

import { hint } from './song-card.styles';
import { SongCardBars } from './grid/SongCardView.Bars';
import { SongCardDegreesToggle } from './SongCardView.Degrees';
import { SongCardMap } from './SongCardView.Map';
import { SongCardReview } from './review/SongCardView.Review';
import { SongCardRhythm } from './rhythm/SongCardView.Rhythm';
import type { CardReviewState } from './review/useCardReview';
import { usePartName } from './usePartName';
import { useReviewControls } from './review/useReviewControls';

type Props = {
  card: SongCard;
  time: number;
  position: CardPosition;
  loopPart: number | null;
  onSeek: (seconds: number) => void;
  isTeacher: boolean;
  canReview: boolean;
  reviewState: CardReviewState;
};

/** The map, the part's chord chart and the bar grid — with the teacher's review where the teacher looks. */
export const SongCardStudy = ({
  card,
  time,
  position,
  loopPart,
  onSeek,
  isTeacher,
  canReview,
  reviewState,
}: Props) => {
  const t = useTranslations('SongCard');
  const partName = usePartName();
  const controls = useReviewControls(card, position, reviewState);
  const { review } = reviewState;
  const [isShowingDegrees, setShowingDegrees] = useState(false);
  const hasDegrees = card.parts.some((part) => part.roman.length > 0);
  const showDegrees = isTeacher || isShowingDegrees;
  const studentPanel = (
    <>
      {hasDegrees && (
        <SongCardDegreesToggle isShowing={isShowingDegrees} onToggle={setShowingDegrees} />
      )}
      {!controls.isApproved && (
        <p className={`${hint} rounded-md bg-[var(--rule-2)] px-2.5 py-2`}>{t('unsure')}</p>
      )}
    </>
  );
  const panel =
    canReview && controls.part ? (
      <SongCardReview
        part={controls.part}
        groupNames={controls.group.map(partName)}
        isApproved={controls.isApproved}
        isEditing={controls.isCorrecting}
        onApprove={controls.approve}
        onEdit={controls.setCorrecting}
      />
    ) : isTeacher ? null : (
      studentPanel
    );

  return (
    <>
      {reviewState.hasFailed && <FormAlert type="error" message={t('reviewFailed')} />}
      <SongCardMap
        card={card}
        time={time}
        position={position}
        loopPart={loopPart}
        onSeek={onSeek}
        isPartApproved={isTeacher ? controls.isPartApproved : null}
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <SongCardBars
          card={card}
          position={position}
          showDegrees={showDegrees}
          onSeek={onSeek}
          edits={review.chordEdits}
          panel={panel}
          onCorrect={canReview ? controls.correctBar : null}
          isUnsure={!isTeacher && !controls.isApproved}
        />
        <SongCardRhythm
          card={card}
          position={position}
          isTeacher={isTeacher}
          edits={review.chordEdits}
          marks={controls.marks}
          strumEditing={canReview ? controls.strumEditing : null}
          isStrumCorrected={controls.isStrumCorrected}
        />
      </div>
    </>
  );
};
