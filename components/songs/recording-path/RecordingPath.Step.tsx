import { Circle, CircleCheck, CircleDashed } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { ToneBadge } from '@/components/shared/ToneBadge';
import type { PathStepView, StepState } from '@/lib/songs/recording-path/recording-path.types';

import { SongRecordingAddButton } from '../recordings/SongRecordingsCard.AddButton';
import { PATH_ROW, RecordingLink, SongName } from './RecordingPath.Parts';

const StepIcon = ({ state }: { state: StepState }) => {
  if (state === 'recorded') {
    return <CircleCheck className="size-5 shrink-0 text-[var(--success)]" aria-hidden="true" />;
  }
  const Icon = state === 'ready' ? Circle : CircleDashed;
  return <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />;
};

/** One step: its state, its recordings, and where the next one is added, or what it waits for. */
export const RecordingPathStep = async ({ step }: { step: PathStepView }) => {
  const t = await getTranslations('RecordingPath');
  const state = t(`states.${step.state}`);

  return (
    <li className={PATH_ROW}>
      <StepIcon state={step.state} />
      <SongName title={step.title} note={step.author ?? t('exercise')} songId={step.songId} />
      <div className="flex flex-wrap items-center gap-1 max-md:pl-8">
        {step.songId ? (
          <>
            <span className="sr-only">{state}</span>
            {step.recordings.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 max-md:-ml-2.5">
                {step.recordings.map((recording) => (
                  <RecordingLink key={recording.id} recording={recording} songTitle={step.title} />
                ))}
              </div>
            )}
            <SongRecordingAddButton songId={step.songId} songTitle={step.title} />
          </>
        ) : (
          <ToneBadge>{state}</ToneBadge>
        )}
      </div>
    </li>
  );
};
