// Course browsing + reading. The list and the course page are one responsive layout.
export { CourseList } from './CourseList';
export { CourseDetailHeader } from './CourseDetail.Header';
export { CourseDetailMore } from './course-detail/CourseDetail.More';
export { CourseDetailChapters } from './CourseDetail.Chapters';
export { TheoryLevelBadge } from './TheoryLevelBadge';
export { ChapterReader } from './reader/ChapterReader';
export { ChapterContent } from './reader/ChapterContent';
export { CourseForm } from './CourseForm';
export { CourseListSkeleton } from './CourseList.Skeleton';
export type {
  TheoryCourse,
  TheoryLesson,
  TheoryChapterRow,
  ChapterNav,
  CourseAccessRecord,
  CourseAccessStudent,
} from './theory.types';

// Lesson authoring + access control — no mobile/desktop split.
// TheoryLessonForm keeps its prefix: components/lessons/form/LessonForm.tsx
// already owns the unprefixed name, so the prefix is load-bearing here.
export { TheoryLessonForm } from './lesson-form/TheoryLessonForm';
export { CourseAccessManager } from './CourseAccessManager';
