import type { ReactNode } from 'react';
import Link from 'next/link';
import { Check, ChevronRight, Lock } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { ToneBadge } from '@/components/shared/ToneBadge';
import type { ChapterState } from './theory-progress.helpers';
import type { TheoryChapterRow } from './theory.types';

interface CourseDetailChaptersProps {
  courseId: string;
  chapters: TheoryChapterRow[];
  isStaff: boolean;
  /** The author or an admin: may add the first chapter. */
  canEdit: boolean;
  /** Student only: the state of each chapter by id. A locked chapter is not a link. */
  states?: Record<string, ChapterState>;
}

const ROW = 'flex items-center gap-3 px-4 py-3 max-md:min-h-14';

/** Numbered chapter list of a course (design v2 2a/2b); drafts and chapter states are marked in words. */
export function CourseDetailChapters({
  courseId,
  chapters,
  isStaff,
  canEdit,
  states,
}: CourseDetailChaptersProps) {
  const t = useTranslations('Theory');

  if (chapters.length === 0) return <NoChapters courseId={courseId} canEdit={canEdit} />;

  return (
    <ol
      aria-label={t('courseDetailChaptersLabel')}
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card"
    >
      {chapters.map((chapter, i) => {
        const state = states?.[chapter.id];
        const body = (
          <ChapterRowBody number={i + 1} chapter={chapter} isMuted={state === 'locked'}>
            {isStaff && !chapter.is_published && <ToneBadge>{t('courseDetailDraft')}</ToneBadge>}
            <ChapterStateMark state={state} />
          </ChapterRowBody>
        );
        return (
          <li key={chapter.id}>
            {state === 'locked' ? (
              <div className={ROW}>{body}</div>
            ) : (
              <Link
                href={`/dashboard/theory/${courseId}/${chapter.id}`}
                className={`group transition-colors hover:bg-accent ${ROW}`}
              >
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function ChapterRowBody({
  number,
  chapter,
  isMuted,
  children,
}: {
  number: number;
  chapter: TheoryChapterRow;
  isMuted: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <span className="w-6 shrink-0 text-right font-mono text-sm text-muted-foreground">
        {number}.
      </span>
      <div className={`min-w-0 flex-1 ${isMuted ? 'text-muted-foreground' : ''}`}>
        <p className="line-clamp-1 font-medium">{chapter.title}</p>
        {chapter.excerpt && (
          <p className="line-clamp-1 text-xs text-muted-foreground">{chapter.excerpt}</p>
        )}
      </div>
      {children}
    </>
  );
}

/** Finished / new / locked in words with an icon; an open chapter keeps the plain chevron. */
function ChapterStateMark({ state }: { state: ChapterState | undefined }) {
  const t = useTranslations('Theory');
  if (state === 'done') {
    return (
      <ToneBadge tone="success" icon={<Check className="size-3.5" aria-hidden="true" />}>
        {t('chapterStateDone')}
      </ToneBadge>
    );
  }
  if (state === 'locked') {
    return (
      <ToneBadge icon={<Lock className="size-3.5" aria-hidden="true" />}>
        {t('chapterStateLocked')}
      </ToneBadge>
    );
  }
  return (
    <>
      {state === 'new' && <ToneBadge tone="gold">{t('chapterStateNew')}</ToneBadge>}
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
    </>
  );
}

function NoChapters({ courseId, canEdit }: { courseId: string; canEdit: boolean }) {
  const t = useTranslations('Theory');
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center">
      <p className="text-sm text-muted-foreground">{t('courseDetailNoChapters')}</p>
      {canEdit && (
        <Button size="sm" variant="outline" asChild>
          <Link href={`/dashboard/theory/${courseId}/new`}>{t('courseDetailAddFirstChapter')}</Link>
        </Button>
      )}
    </div>
  );
}
