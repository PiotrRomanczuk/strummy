/**
 * Health Check API Endpoint
 *
 * GET /api/health — Returns status for all 8 external service integrations.
 * Admin only. Max 8s total timeout.
 */

import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getSessionUser } from '@/lib/auth/session';
import {
  checkSupabaseLocal,
  checkSupabaseRemote,
  checkSpotify,
  checkGoogleCalendar,
  checkGoogleDrive,
  checkEmailSmtp,
  checkOpenRouter,
  checkOllama,
  computeOverall,
} from '@/lib/health/checkers';
import { CRON_REGISTRY } from '@/lib/health/cron-registry';
import { SERVICE_IDS, failedCheck, identifyCheck } from '@/lib/health/service-message';
import type { HealthResponse } from '@/types/health';

async function verifyAdmin() {
  const supabase = await createClient();
  const user = await getSessionUser();
  if (!user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };

  const { data: profile } = await supabase
    .from('profiles')
    .select('is_admin')
    .eq('user_id', user.id)
    .single();
  if (!profile?.is_admin)
    return { error: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) };

  return { user };
}

export async function GET(): Promise<NextResponse> {
  const auth = await verifyAdmin();
  if ('error' in auth && auth.error) return auth.error;

  const DEADLINE = 8000;
  const deadline = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Health check deadline exceeded')), DEADLINE)
  );

  try {
    const checks = await Promise.race([
      Promise.allSettled([
        checkSupabaseLocal(),
        checkSupabaseRemote(),
        checkSpotify(),
        checkGoogleCalendar(),
        checkGoogleDrive(),
        checkEmailSmtp(),
        checkOpenRouter(),
        checkOllama(),
      ]),
      deadline,
    ]);

    // Same order as SERVICE_IDS; every row gets its stable id and message code.
    const [local, remote, spotify, gcal, gdrive, gmail, openrouter, ollama] = checks.map((r, i) =>
      r.status === 'fulfilled'
        ? identifyCheck(SERVICE_IDS[i], r.value)
        : failedCheck(SERVICE_IDS[i], r.reason)
    );

    const allServices = [local, remote, spotify, gcal, gdrive, gmail, openrouter, ollama];

    const response: HealthResponse = {
      overall: computeOverall(allServices),
      services: {
        supabaseLocal: local,
        supabaseRemote: remote,
        spotify,
        googleCalendar: gcal,
        googleDrive: gdrive,
        gmailSmtp: gmail,
        openrouter,
        ollama,
      },
      crons: CRON_REGISTRY,
      checkedAt: new Date().toISOString(),
    };

    return NextResponse.json(response);
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
