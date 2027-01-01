import type { WithApiAuthOptions } from '@/lib/auth/withApiAuth';

/**
 * Gate options of the external songs API (API key or cookie session).
 * Songs are one shared library (songs_select_active / songs_*_staff):
 * every role reads live songs, teachers and admins write.
 */
export const EXTERNAL_SONG_READ: WithApiAuthOptions = {
  allowApiKey: true,
  requiredRole: ['admin', 'teacher', 'student'],
};

export const EXTERNAL_SONG_WRITE: WithApiAuthOptions = {
  allowApiKey: true,
  requiredRole: ['admin', 'teacher'],
};
