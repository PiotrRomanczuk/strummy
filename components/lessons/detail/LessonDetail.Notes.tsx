import { getTranslations } from 'next-intl/server';

import { LessonNotesEditor } from './LessonDetail.NotesEditor';
import { Card, CardHeader } from './LessonDetailPrimitives';

/** Claude Design "Plan i obserwacje / Notatki z lekcji": editable for the teacher, text for the student. */
export const LessonNotesCard = async ({
  notes,
  lessonId,
  canEdit,
}: {
  notes: string | null;
  lessonId: string;
  canEdit: boolean;
}) => {
  const t = await getTranslations('Lessons');
  if (canEdit) {
    // Keyed on the server value: notes written elsewhere (the transcript
    // draft) must replace the editor's stale state, or the next blur
    // would save the old text over them.
    return <LessonNotesEditor key={notes ?? ''} lessonId={lessonId} initial={notes ?? ''} />;
  }
  return (
    <Card>
      <CardHeader eyebrow={t('planEyebrow')} title={t('lessonNotesTitle')} />
      <div className="px-6 pb-[22px]">
        <div className="whitespace-pre-wrap rounded-lg border border-[var(--rule)] bg-[var(--paper)] px-4 py-3.5 text-[13px] leading-[1.55] text-[var(--ink-2)]">
          {notes || <em className="text-[var(--ink-4)]">{t('noNotesShort')}</em>}
        </div>
      </div>
    </Card>
  );
};
