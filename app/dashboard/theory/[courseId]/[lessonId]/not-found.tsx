import { ChapterNotFound } from '@/components/theory/ChapterReader.NotFound';

export default function LessonNotFound() {
  return <ChapterNotFound href="/dashboard/theory" isCourse={false} />;
}
