import { ChapterNotFound } from '@/components/theory/reader/ChapterReader.NotFound';

export default function LessonNotFound() {
  return <ChapterNotFound href="/dashboard/theory" isCourse={false} />;
}
