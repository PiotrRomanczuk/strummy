'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import type { HealthResponse, IdentifiedServiceCheck } from '@/types/health';

import type { AdminHealthState } from './admin-health.helpers';

type AdminHealth = { state: AdminHealthState; retry: () => void };

const AdminHealthContext = createContext<AdminHealth>({
  state: { status: 'loading' },
  retry: () => undefined,
});

/**
 * One `/api/health` request per visit, shared by the page header, the pulse
 * card and both Services layouts (phone and desktop are mounted together).
 * Fetched after paint so a slow provider never holds the dashboard.
 */
export function AdminHealthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AdminHealthState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let isCancelled = false;
    fetch('/api/health', { cache: 'no-store' })
      .then((r) => (r.ok ? (r.json() as Promise<Partial<HealthResponse>>) : null))
      .then((body) => {
        if (isCancelled) return;
        const services: IdentifiedServiceCheck[] = Object.values(body?.services ?? {});
        setState(body?.services ? { status: 'ready', services } : { status: 'failed' });
      })
      .catch(() => !isCancelled && setState({ status: 'failed' }));
    return () => {
      isCancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  const value = useMemo(() => ({ state, retry }), [state, retry]);
  return <AdminHealthContext.Provider value={value}>{children}</AdminHealthContext.Provider>;
}

export const useAdminHealth = () => useContext(AdminHealthContext);
