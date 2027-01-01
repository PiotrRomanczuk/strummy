export interface TheoryCourse {
  id: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  level: string;
  is_published: boolean;
  /** The shared course every teacher may give to their own students. */
  is_starter: boolean;
  lesson_count: number;
  /** Students it was given to; only on courses the caller gives. */
  student_count?: number;
  sort_order: number;
  created_at: string;
}

export interface TheoryLesson {
  id: string;
  title: string;
  content: string;
  excerpt: string | null;
  is_published: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ChapterNav {
  id: string;
  title: string;
}

/** One chapter row on the course page (a slice of `TheoryLesson`). */
export interface TheoryChapterRow {
  id: string;
  title: string;
  excerpt: string | null;
  is_published: boolean;
  sort_order: number;
}

/** A student's access to a course, as returned by `getCourseAccess`. */
export interface CourseAccessRecord {
  id: string;
  profile_id: string;
  granted_at: string;
  user: { id: string; full_name: string | null; email: string } | null;
}

export interface CourseAccessStudent {
  id: string;
  full_name: string | null;
  email: string;
}
