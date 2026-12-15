export interface LessonQueryParams {
  userId?: string;
  studentId?: string;
  filter?: string;
  sort?: 'created_at' | 'date' | 'lesson_number';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
  /** API-key callers: only lessons this profile teaches or takes (apiReadClient). */
  ownerScope?: string | null;
}

export interface LessonError {
  error: string;
  status: number;
}

export interface UserProfile {
  /** `profiles.id` of the caller; the owner checks on one lesson need it. */
  profileId?: string;
  isAdmin: boolean;
  isTeacher: boolean | null;
  isStudent: boolean | null;
}

export type SupabaseClient = Awaited<
  ReturnType<typeof import('../../../../lib/supabase/server').createClient>
>;
