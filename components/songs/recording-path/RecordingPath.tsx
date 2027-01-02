import { getTranslations } from 'next-intl/server';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import type { RecordingPathView } from '@/lib/songs/recording-path/recording-path.types';

import { RecordingPathNext } from './RecordingPath.Next';
import { RecordingPathOffPath } from './RecordingPath.OffPath';
import { PATH_HEADING, PATH_LIST } from './RecordingPath.Parts';
import { RecordingPathStep } from './RecordingPath.Step';

/** The owner's way through the songs and exercises of a level, one recording per step (SNG-19). */
export const RecordingPath = async ({ path }: { path: RecordingPathView }) => {
  const t = await getTranslations('RecordingPath');

  return (
    <div className="max-w-4xl">
      <ListPageHeader className="mb-6" title={t('title')} subtitle={t('subtitle')} />
      <RecordingPathNext path={path} />
      <ol className="mt-8 flex flex-col gap-6">
        {path.stages.map((stage, i) => (
          <li key={stage.title}>
            <h2 className={PATH_HEADING}>
              {i + 1}. {stage.title}
            </h2>
            <ul className={PATH_LIST}>
              {stage.steps.map((step) => (
                <RecordingPathStep key={step.key} step={step} />
              ))}
            </ul>
          </li>
        ))}
      </ol>
      <RecordingPathOffPath items={path.offPath} />
    </div>
  );
};
