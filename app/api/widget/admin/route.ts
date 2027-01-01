/**
 * Admin widget for iOS Scriptable: platform totals, upcoming lessons and the
 * most active teachers, for an admin's session or API key.
 */
import { NextRequest, NextResponse } from 'next/server';

import { apiReadClient } from '@/lib/auth/api-read-client';
import { withApiAuth, type ApiAuthed } from '@/lib/auth/withApiAuth';
import { createLogger } from '@/lib/logger';
import {
  getWidgetAdminStats,
  getWidgetTopTeachers,
  getWidgetUpcomingLessons,
} from '@/lib/services/admin-widget-queries';

const log = createLogger('widget-admin');

export async function GET(request: NextRequest) {
  return withApiAuth(request, { allowApiKey: true, requiredRole: 'admin' }, readWidget);
}

async function readWidget(authed: ApiAuthed, request: Request) {
  try {
    // An admin is not owner-scoped: a key request reads with the service client.
    const { supabase } = await apiReadClient(authed, request);
    const [profile, stats, upcomingLessons, topTeachers] = await Promise.all([
      supabase.from('profiles').select('full_name').eq('id', authed.profileId).single(),
      getWidgetAdminStats(supabase),
      getWidgetUpcomingLessons(supabase),
      getWidgetTopTeachers(supabase),
    ]);

    return NextResponse.json({
      user: { name: profile.data?.full_name || 'Admin', role: 'admin' },
      stats: {
        ...stats,
        lessons: { ...stats.lessons, upcoming7Days: upcomingLessons.length },
      },
      upcomingLessons,
      topTeachers,
      lastUpdated: new Date().toISOString(),
    });
  } catch (error) {
    log.error('Admin widget read failed', error);
    return NextResponse.json({ error: 'Failed to fetch admin widget data.' }, { status: 500 });
  }
}
