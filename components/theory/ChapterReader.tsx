import { useTranslations } from 'next-intl';
import { ChapterContent } from './ChapterContent';
import { ChapterReaderHeader } from './ChapterReader.Header';
import { ChapterReaderNav } from './ChapterReader.Nav';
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
  /** Teacher or admin: sees the "Draft" label and the "Edit" button. */
  canEdit: boolean;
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
  canEdit,
}: ChapterReaderProps) {
  const t = useTranslations('Theory');
  const hasContent = lesson.content.trim().length > 0;

  return (
    <article className="mx-auto max-w-3xl px-4 py-6 md:px-8 md:py-8">
      <header>
        <ChapterReaderHeader
          courseId={courseId}
          courseTitle={courseTitle}
          lessonId={lesson.id}
          isPublished={lesson.is_published}
          position={position}
          canEdit={canEdit}
        />

        <h1 className="mt-4 font-serif text-[28px] font-normal leading-tight text-[var(--ink)] md:text-4xl">
          {lesson.title}
        </h1>
        {lesson.excerpt && <p className="mt-2 italic text-[var(--ink-3)]">{lesson.excerpt}</p>}
      </header>

      <div className="mt-4">
        {hasContent ? (
          <ChapterContent content={lesson.content} />
        ) : (
          <p className="text-sm italic text-[var(--ink-3)]">{t('chapterEmpty')}</p>
        )}
      </div>

      <ChapterReaderNav
        courseId={courseId}
        prev={position.prev}
        next={position.next}
        isLast={position.isLast}
      />
    </article>
  );
}
