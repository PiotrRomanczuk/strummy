'use client';

import { useEffect } from 'react';
import { usePostHog } from 'posthog-js/react';

interface PostHogIdentifyProps {
  userId: string | null;
  isAdmin: boolean;
  isTeacher: boolean;
  isStudent: boolean;
}

export function PostHogIdentify({ userId, isAdmin, isTeacher, isStudent }: PostHogIdentifyProps) {
  const posthog = usePostHog();

  useEffect(() => {
    // Not set up: no key, or a page analytics stays off.
    if (!posthog?.__loaded) return;

    if (userId) {
      posthog.identify(userId, {
        is_admin: isAdmin,
        is_teacher: isTeacher,
        is_student: isStudent,
      });
    } else {
      posthog.reset();
    }
  }, [posthog, userId, isAdmin, isTeacher, isStudent]);

  return null;
}
