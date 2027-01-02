import Link from 'next/link';
import { Circle, CircleCheck, CircleDashed } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { ToneBadge } from '@/components/shared/ToneBadge';
import { Button } from '@/components/ui/button';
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

/** A recording is removed on its song's page. The title of the step leads to one; another copy of the song has its own. */
const StepRecordings = async ({ step }: { step: PathStepView }) => {
  const t = await getTranslations('RecordingPath');
  if (step.recordings.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1 max-md:-ml-2.5">
      {step.recordings.map((recording) => (
        <div key={recording.id} className="flex flex-wrap items-center gap-1">
          <RecordingLink recording={recording} songTitle={step.title} />
          {recording.songId !== step.songId && (
            <Button asChild variant="link" size="sm">
              <Link href={`/dashboard/songs/${recording.songId}`}>
                {t('otherCopy')}
                <span className="sr-only">: {step.title}</span>
              </Link>
            </Button>
          )}
        </div>
      ))}
    </div>
  );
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
            <StepRecordings step={step} />
            <SongRecordingAddButton songId={step.songId} songTitle={step.title} />
          </>
        ) : (
          <ToneBadge>{state}</ToneBadge>
        )}
      </div>
    </li>
  );
};
