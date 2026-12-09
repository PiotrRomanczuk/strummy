'use server';

import { getAvailableModels } from '@/app/actions/ai';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { logger } from '@/lib/logger';

export interface AIStatus {
  status: 'connected' | 'error' | 'loading';
  provider: string;
  latency: number;
  modelsCount: number;
  message?: string;
  lastChecked: string;
}

export async function checkOpenRouterStatus(): Promise<AIStatus> {
  const start = Date.now();

  try {
    // 1. Admin only — the component is admin-only too, but the action must check on its own. Roles come from
    // profiles via the auth loader; user_roles is a retired table nothing writes (OpenProject 1454).
    const { profileId, isAdmin } = await getUserWithRolesSSR();
    if (!profileId || !isAdmin) {
      throw new Error('Unauthorized: Admin access required');
    }

    // 2. Check AI Provider & Models
    // This function inside app/actions/ai.ts already handles auth and provider initialization
    const result = await getAvailableModels();

    const latency = Date.now() - start;

    if (result.error) {
      return {
        status: 'error',
        provider: result.providerName || 'Unknown',
        latency,
        modelsCount: 0,
        message: result.error,
        lastChecked: new Date().toISOString(),
      };
    }

    return {
      status: 'connected',
      provider: result.providerName || 'Unknown',
      latency,
      modelsCount: result.models?.length || 0,
      lastChecked: new Date().toISOString(),
    };
  } catch (error) {
    logger.error('AI Status Check Failed:', error);
    return {
      status: 'error',
      provider: 'Unknown',
      latency: Date.now() - start,
      modelsCount: 0,
      message: error instanceof Error ? error.message : 'Unknown error',
      lastChecked: new Date().toISOString(),
    };
  }
}
