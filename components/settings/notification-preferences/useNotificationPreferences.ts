'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getUserNotificationPreferences,
  updateNotificationPreference,
  updateAllNotificationPreferences,
} from '@/app/actions/notification-preferences';
import { NotificationPreference, NotificationType } from '@/types/notifications';

interface UseNotificationPreferencesReturn {
  preferences: NotificationPreference[];
  isLoading: boolean;
  /** The list could not be loaded (the view shows a retry, in its own language). */
  loadFailed: boolean;
  /** The last change was refused and has been reverted. */
  saveFailed: boolean;
  togglePreference: (type: NotificationType, enabled: boolean) => Promise<void>;
  toggleAll: (enabled: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

/**
 * Custom hook for managing notification preferences.
 * profileId (profiles.id, not the auth id) is supplied by the parent RSC to avoid a dependency on the removed AuthProvider.
 */
/**
 * Loads preferences. Only the most recent load may write state: a slower,
 * older response (the dev double-mount, or a refresh racing the first load)
 * used to land after a toggle and overwrite it with pre-toggle values — the
 * switch showed "on" while the database said "off".
 */
function usePreferencesLoad(profileId: string) {
  const [preferences, setPreferences] = useState<NotificationPreference[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const latestRequest = useRef(0);

  const fetchPreferences = useCallback(async () => {
    const request = ++latestRequest.current;
    const isCurrent = () => request === latestRequest.current;
    setIsLoading(true);
    setLoadFailed(false);

    try {
      const result = await getUserNotificationPreferences(profileId);
      if (!isCurrent()) return;

      if (result.success && result.data) {
        setPreferences(result.data);
      } else {
        setLoadFailed(true);
      }
    } catch {
      if (!isCurrent()) return;
      setLoadFailed(true);
    } finally {
      if (isCurrent()) setIsLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    fetchPreferences();
    // Unmount (or the dev double-mount) invalidates the in-flight load.
    return () => {
      latestRequest.current += 1;
    };
  }, [fetchPreferences]);

  /** A user change outranks any load still in flight. */
  const invalidateLoads = () => {
    latestRequest.current += 1;
    setIsLoading(false);
  };

  return {
    preferences,
    setPreferences,
    isLoading,
    loadFailed,
    fetchPreferences,
    invalidateLoads,
  };
}

export function useNotificationPreferences(profileId: string): UseNotificationPreferencesReturn {
  const { preferences, setPreferences, isLoading, loadFailed, fetchPreferences, invalidateLoads } =
    usePreferencesLoad(profileId);
  const [saveFailed, setSaveFailed] = useState(false);

  const togglePreference = async (type: NotificationType, enabled: boolean) => {
    invalidateLoads();
    setSaveFailed(false);
    // Optimistic update
    setPreferences((prev) =>
      prev.map((p) => (p.notification_type === type ? { ...p, enabled } : p))
    );

    try {
      const result = await updateNotificationPreference(profileId, type, enabled);

      if (!result.success) {
        // Revert on error
        setPreferences((prev) =>
          prev.map((p) => (p.notification_type === type ? { ...p, enabled: !enabled } : p))
        );
        setSaveFailed(true);
      }
    } catch {
      // Revert on error
      setPreferences((prev) =>
        prev.map((p) => (p.notification_type === type ? { ...p, enabled: !enabled } : p))
      );
      setSaveFailed(true);
    }
  };

  const toggleAll = async (enabled: boolean) => {
    invalidateLoads();
    setSaveFailed(false);
    // Optimistic update
    const previousPreferences = [...preferences];
    setPreferences((prev) => prev.map((p) => ({ ...p, enabled })));

    try {
      const result = await updateAllNotificationPreferences(profileId, enabled);

      if (!result.success) {
        // Revert on error
        setPreferences(previousPreferences);
        setSaveFailed(true);
      }
    } catch {
      // Revert on error
      setPreferences(previousPreferences);
      setSaveFailed(true);
    }
  };

  const refresh = async () => {
    await fetchPreferences();
  };

  return {
    preferences,
    isLoading,
    loadFailed,
    saveFailed,
    togglePreference,
    toggleAll,
    refresh,
  };
}
