import { useTranslations } from 'next-intl';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { ChapterContent } from './ChapterContent';
import { ChapterReaderFinish } from './ChapterReader.Finish';
import { ChapterReaderHeader } from './ChapterReader.Header';
import { ChapterReaderNav } from './ChapterReader.Nav';
import { ChapterQuestions } from '../questions/ChapterQuestions';
import type { ChapterQuestion } from '../questions/theory-questions.types';
import type { ChapterNav } from '../theory.types';
import type { ChapterPosition } from './chapter-reader.helpers';

interface ChapterReaderProps {
  courseId: string;
  courseTitle: string;
  lesson: {
    id: string;
    title: string;
    excerpt: string | null;
    content: string;
    is_published: boolean;
  };
  position: ChapterPosition;
  /** Teacher or admin: an unpublished chapter is marked "Draft". */
  isStaff: boolean;
  /** The course author or an admin: sees the "Edit" button. */
  canEdit: boolean;
  /**
   * Student only: the chapter's state and the one that follows. `position.next` is then
   * null while that chapter is locked, and "finish and go on" is the way forward.
   */
  progress?: { isDone: boolean; next: ChapterNav | null; isNextOpen: boolean };
  /** Student only: their questions under this chapter; shows the question card. */
  questions?: ChapterQuestion[];
}

/**
 * Chapter reader, design v2 (4a). One responsive layout: header with the way
 * back, "Chapter N of M" and the position bar, the chapter in a reading column,
 * previous / next below (stuck to the bottom on a phone). Server component:
 * data comes from the page, nothing is fetched here.
 */
export function ChapterReader({
  courseId,
  courseTitle,
  lesson,
  position,
  isStaff,
  canEdit,
  progress,
  questions,
}: ChapterReaderProps) {
  return (
    <article className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-8">
      <header>
        <ChapterReaderHeader
          courseId={courseId}
          courseTitle={courseTitle}
          lessonId={lesson.id}
          isDraft={isStaff && !lesson.is_published}
          position={position}
          canEdit={canEdit}
        />

        <div className="mt-4">
          <ListPageHeader title={lesson.title} subtitle={lesson.excerpt ?? undefined} />
        </div>
      </header>

      <ChapterBody content={lesson.content} />

      {progress && (
        <ChapterReaderFinish
          courseId={courseId}
          lessonId={lesson.id}
          isDone={progress.isDone}
          next={progress.next}
          isNextOpen={progress.isNextOpen}
        />
      )}

      {questions && <ChapterQuestions lessonId={lesson.id} questions={questions} />}

      <ChapterReaderNav
        courseId={courseId}
        prev={position.prev}
        next={position.next}
        isLast={position.isLast}
      />
    </article>
  );
}

/** The chapter itself, or a line saying it has no text yet. */
function ChapterBody({ content }: { content: string }) {
  const t = useTranslations('Theory');

  return (
    <div className="mt-4">
      {content.trim().length > 0 ? (
        <ChapterContent content={content} />
      ) : (
        <p className="text-sm italic text-[var(--ink-3)]">{t('chapterEmpty')}</p>
      )}
    </div>
  );
}
