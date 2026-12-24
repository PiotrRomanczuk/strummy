/**
 * Pure, client-safe helpers for the student-detail health surface.
 *
 * MUST stay free of any server-only import (no lib/supabase/server, no
 * next/headers) — these run inside the client bundle via
 * StudentDetail.Body. All time-derived values take an explicit `now`
 * so callers (server) compute them deterministically and pass results down,
 * keeping the client render hydration-safe.
 */

import { lastStudioDays, studioDay } from '@/lib/utils/studio-day';

const DAY_MS = 86_400_000;

export type HealthStatus = 'on_track' | 'watch' | 'at_risk';

/**
 * The one practice-recency model. Every surface — student detail, the teacher
 * dashboard's Needs-attention list and health dots, the studio roster — reads
 * these; before they did not, and a 7–13-day student showed a red dot on the
 * dashboard while their own profile said "watch".
 */
export const PRACTICE_WATCH_DAYS = 7;
export const PRACTICE_AT_RISK_DAYS = 14;

/** Tier for whole days since practice; never practiced (null) is at risk. */
export function practiceTier(days: number | null): HealthStatus {
  if (days === null || days >= PRACTICE_AT_RISK_DAYS) return 'at_risk';
  return days >= PRACTICE_WATCH_DAYS ? 'watch' : 'on_track';
}

export type StudentHealth = {
  status: HealthStatus;
  /** Whole days since the most recent practice; null when never practiced. */
  daysSincePractice: number | null;
  lastPracticedAt: string | null;
};

/**
 * A student who has never practiced is not flagged at risk until they have had
 * this many days since being added — they have not had a chance yet.
 */
export const NEW_STUDENT_GRACE_DAYS = 7;

/** Health from the most recent practice (tiers: see practiceTier). */
export function computeHealth(
  lastPracticedAt: string | null,
  now: Date,
  addedAt: string | null = null
): StudentHealth {
  if (!lastPracticedAt) {
    const addedDays = addedAt ? (now.getTime() - new Date(addedAt).getTime()) / DAY_MS : Infinity;
    const isNew = addedDays < NEW_STUDENT_GRACE_DAYS;
    return {
      status: isNew ? 'on_track' : 'at_risk',
      daysSincePractice: null,
      lastPracticedAt: null,
    };
  }
  const days = Math.floor((now.getTime() - new Date(lastPracticedAt).getTime()) / DAY_MS);
  return {
    status: practiceTier(Math.max(0, days)),
    daysSincePractice: Math.max(0, days),
    lastPracticedAt,
  };
}

/** Most recent `lastPracticedAt` across a student's repertoire rows. */
export function latestPracticedAt(rows: { lastPracticedAt: string | null }[]): string | null {
  let latest: string | null = null;
  for (const row of rows) {
    if (row.lastPracticedAt && (!latest || new Date(row.lastPracticedAt) > new Date(latest))) {
      latest = row.lastPracticedAt;
    }
  }
  return latest;
}

/**
 * Latest timestamp among several practice sources (repertoire rows and logged
 * practice sessions), so a session logged today counts even when no repertoire
 * row has been touched.
 */
export function latestOf(...dates: (string | null | undefined)[]): string | null {
  let latest: string | null = null;
  for (const d of dates) {
    if (d && (!latest || new Date(d) > new Date(latest))) latest = d;
  }
  return latest;
}

/** A single day's practice total. `date` is the studio's day, `YYYY-MM-DD`. */
export type PracticeDay = { date: string; minutes: number };

/** How far back a streak is counted, on the student's own page and on the teacher's card. */
export const PRACTICE_HISTORY_DAYS = 120;

/**
 * Zero-filled trailing-`days` buckets (oldest → newest) from raw sessions.
 * Days with no practice appear as `minutes: 0` so the chart keeps a fixed width.
 */
export function bucketPracticeByDay(
  sessions: { createdAt: string; durationMinutes: number }[],
  days: number,
  now: Date
): PracticeDay[] {
  const buckets = new Map(lastStudioDays(days, now).map((date) => [date, 0]));
  for (const session of sessions) {
    const date = studioDay(session.createdAt);
    const minutes = buckets.get(date);
    if (minutes !== undefined) buckets.set(date, minutes + session.durationMinutes);
  }
  return [...buckets].map(([date, minutes]) => ({ date, minutes }));
}

/** Minutes practiced over the trailing 7 days of a bucketed series. */
export const weekMinutes = (days: PracticeDay[]): number =>
  days.slice(-7).reduce((sum, day) => sum + day.minutes, 0);

/** No per-student daily-target column exists yet — a shared default for the goal line. */
export const DEFAULT_DAILY_GOAL_MIN = 30;
