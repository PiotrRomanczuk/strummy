/**
 * Rate Limiter for Authentication Operations — Supabase-backed
 *
 * Uses auth_rate_limits table via Supabase RPC to enforce rate limits.
 * Stateless per invocation — works correctly on Vercel serverless.
 */

import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

/**
 * Rate limiter configuration
 */
export interface AuthRateLimiterConfig {
  maxAttempts: number;
  windowMs: number;
}

/**
 * Default rate limit configurations for auth operations
 */
export const AUTH_RATE_LIMITS = {
  passwordReset: {
    maxAttempts: 5,
    windowMs: 60 * 60 * 1000, // 5 attempts per hour
  },
  login: {
    maxAttempts: 10,
    windowMs: 15 * 60 * 1000, // 10 attempts per 15 minutes
  },
  signup: {
    maxAttempts: 3,
    windowMs: 60 * 60 * 1000, // 3 attempts per hour
  },
  resendEmail: {
    maxAttempts: 3,
    windowMs: 60 * 60 * 1000, // 3 attempts per hour
  },
} as const;

/**
 * Rate limit result
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
  retryAfter?: number;
  /** Refused because the database did not answer, not for too many attempts. */
  isUnchecked?: boolean;
}

/** How long to ask the caller to wait when the limit itself could not be checked. */
const RETRY_AFTER_FAILURE_SECONDS = 60;

/** Asks once more when a request fails: one dropped connection must not keep a person out. */
async function withOneRetry<T extends { error: unknown }>(request: () => PromiseLike<T>) {
  const answer = await request();
  return answer.error ? request() : answer;
}

/**
 * Record this attempt, then decide by the number of attempts in the window,
 * this one included. The order matters: every attempt is stored before anybody
 * counts, so the limit also holds for attempts that arrive at the same moment.
 * Fails closed: an attempt that cannot be recorded or counted, tried twice, is
 * refused as `isUnchecked`. Nothing is kept of it, so the next one starts afresh.
 */
export async function checkAuthRateLimit(
  identifier: string,
  operation: keyof typeof AUTH_RATE_LIMITS
): Promise<RateLimitResult> {
  const config = AUTH_RATE_LIMITS[operation];
  const resetTime = Date.now() + config.windowMs;
  const refuse = (retryAfter: number) => ({ allowed: false, remaining: 0, resetTime, retryAfter });
  const refuseUnchecked = (reason: string, error: unknown) => {
    logger.error(`[RateLimit] ${reason}`, error);
    return { ...refuse(RETRY_AFTER_FAILURE_SECONDS), isUnchecked: true };
  };

  try {
    const supabase = createAdminClient();

    // No `attempted_at`: the window is measured by the database's clock.
    const { error: recordError } = await withOneRetry(() =>
      supabase.from('auth_rate_limits').insert({ identifier, operation })
    );
    if (recordError) return refuseUnchecked('Could not record an attempt', recordError);

    const { data: count, error: countError } = await withOneRetry(() =>
      supabase.rpc('check_auth_rate_limit', {
        p_identifier: identifier,
        p_operation: operation,
        p_window_ms: config.windowMs,
      })
    );
    if (countError) return refuseUnchecked('Could not count the attempts', countError);

    const used = count ?? 1;
    if (used > config.maxAttempts) return refuse(Math.ceil(config.windowMs / 1000));
    return { allowed: true, remaining: config.maxAttempts - used, resetTime };
  } catch (err) {
    return refuseUnchecked('Unexpected error during rate limit check:', err);
  }
}

/**
 * Reset rate limit for a specific identifier and operation.
 * Useful for clearing limits after successful verification.
 */
export async function resetAuthRateLimit(
  identifier: string,
  operation: keyof typeof AUTH_RATE_LIMITS
): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase
      .from('auth_rate_limits' as never)
      .delete()
      .eq('identifier' as never, identifier as never)
      .eq('operation' as never, operation as never);
  } catch {
    // Best effort — don't block on cleanup failure
  }
}

/**
 * Clear all rate limit entries (useful for testing)
 */
export async function clearAllAuthRateLimits(): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase
      .from('auth_rate_limits' as never)
      .delete()
      .neq('id' as never, '00000000-0000-0000-0000-000000000000' as never);
  } catch {
    // Best effort
  }
}

/**
 * Clean up expired rate limit entries via DB function.
 * Called from the notification cron job.
 */
export async function cleanupExpiredAuthEntries(): Promise<void> {
  try {
    const supabase = createAdminClient();
    await supabase.rpc('cleanup_auth_rate_limits' as never);
  } catch {
    // Best effort — don't block cron on cleanup failure
  }
}
