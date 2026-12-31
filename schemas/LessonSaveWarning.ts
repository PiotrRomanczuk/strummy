/**
 * What a saved lesson could not do. The lesson exists, so the caller must not
 * send it again; the form shows each warning in the user's language.
 */
export type LessonSaveWarning = 'songs_not_saved' | 'calendar_not_updated';
