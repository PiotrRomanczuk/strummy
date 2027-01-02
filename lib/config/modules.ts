/**
 * Module registry: which part of the app owns which route, and which parts are
 * switched on in this environment.
 *
 * NEXT_PUBLIC_ENABLED_MODULES (not a secret; read by proxy, server and menu):
 *  - unset or empty: every module is on. This is production.
 *  - `none`: only the core — sign-in, dashboard home, profile, settings,
 *    notifications.
 *  - `users,songs`: the core plus these. What a module requires is switched on
 *    with it, so `lessons` also brings `songs` and `users`.
 *
 * It is inlined at build time: restart `next dev` (or rebuild) after a change.
 *
 * Turning a module off blocks its pages and API routes in `proxy.ts` and drops
 * its menu items. It does NOT stop cron jobs, webhooks, or a Server Action
 * called from a page of a module that is on.
 */

import { isAiEnabled } from './ai';

interface ModuleDefinition {
  /** Modules this one cannot work without. */
  requires: readonly string[];
  /** Path prefixes, matched on whole segments; the longest match wins. */
  routes: readonly string[];
}

export const MODULES = {
  users: {
    requires: [],
    routes: [
      '/dashboard/users',
      '/api/users',
      '/api/profiles',
      '/api/students',
      '/api/teachers',
      '/api/teacher/students',
      '/api/admin/users',
      '/api/exports',
      '/api/cohorts',
    ],
  },
  songs: {
    requires: ['users'],
    routes: [
      '/dashboard/songs',
      '/dashboard/admin/drive-videos',
      '/dashboard/admin/recording-path',
      '/dashboard/admin/spotify-connect',
      '/api/song',
      '/api/spotify',
      '/api/drive',
      '/api/external/songs',
      '/api/admin/drive-sync',
      '/api/admin/drive-videos',
      '/api/admin/spotify-enrich',
      '/api/admin/youtube-suggest',
    ],
  },
  lessons: {
    requires: ['users', 'songs'],
    routes: [
      '/dashboard/lessons',
      '/api/lessons',
      '/api/admin/lessons',
      '/api/student/lessons',
      '/api/teacher/lessons',
      '/api/transcripts',
    ],
  },
  assignments: {
    requires: ['lessons'],
    routes: ['/dashboard/assignments', '/api/assignments'],
  },
  repertoire: {
    requires: ['songs'],
    routes: [
      '/dashboard/repertoire',
      '/dashboard/admin/repertoire-stats',
      '/api/repertoire',
      '/api/student/song-status-history',
      '/api/admin/repertoire-stats',
    ],
  },
  exercises: { requires: ['songs'], routes: ['/dashboard/exercises'] },
  practice: { requires: ['songs'], routes: ['/dashboard/practice'] },
  skills: {
    requires: ['users'],
    routes: ['/dashboard/skills', '/dashboard/my-skills', '/dashboard/chord-map'],
  },
  theory: { requires: [], routes: ['/dashboard/theory'] },
  fretboard: { requires: [], routes: ['/dashboard/fretboard'] },
  calendar: { requires: ['lessons'], routes: ['/dashboard/calendar', '/api/calendar'] },
  billing: { requires: ['lessons'], routes: ['/dashboard/billing'] },
  // Also needs the AI switch (ai.ts), with or without a module selection.
  ai: {
    requires: ['assignments'],
    routes: [
      '/dashboard/ai',
      '/dashboard/admin/prompts',
      '/api/ai',
      '/api/admin/song-chord-extract',
    ],
  },
  admin: {
    requires: ['users'],
    routes: [
      '/dashboard/admin',
      '/dashboard/logs',
      '/dashboard/tasks',
      '/api/admin',
      '/api/content',
      '/api/database',
      '/api/external/database',
      '/api/widget/admin',
    ],
  },
} as const satisfies Record<string, ModuleDefinition>;

export type ModuleId = keyof typeof MODULES;

export const MODULE_IDS = Object.keys(MODULES) as ModuleId[];

/** Always on: signing in, the shell around every module, machine endpoints. */
const CORE_ROUTES = [
  '/dashboard/profile',
  '/dashboard/settings',
  '/dashboard/notifications',
  '/api/api-keys',
  '/api/auth',
  '/api/cron',
  '/api/dashboard',
  '/api/health',
  '/api/notifications',
  '/api/oauth2',
  '/api/users/profile',
  '/api/webhooks',
  '/api/widget/dashboard',
];

const ROUTE_OWNERS: ReadonlyArray<{ prefix: string; owner: ModuleId | 'core' }> = [
  ...CORE_ROUTES.map((prefix) => ({ prefix, owner: 'core' as const })),
  ...MODULE_IDS.flatMap((owner) => MODULES[owner].routes.map((prefix) => ({ prefix, owner }))),
].sort((a, b) => b.prefix.length - a.prefix.length);

function isUnder(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/** The module a path belongs to; null for an app path nobody registered. */
export function getRouteOwner(pathname: string): ModuleId | 'core' | null {
  // Exact on purpose: as a prefix it would claim every unregistered page.
  if (pathname === '/dashboard') return 'core';
  if (!isUnder(pathname, '/dashboard') && !isUnder(pathname, '/api')) return 'core';
  return ROUTE_OWNERS.find(({ prefix }) => isUnder(pathname, prefix))?.owner ?? null;
}

function configuredNames(): string[] {
  return (process.env.NEXT_PUBLIC_ENABLED_MODULES ?? '')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
}

function isModuleId(name: string): name is ModuleId {
  return Object.hasOwn(MODULES, name);
}

/** True when this environment runs with a chosen set of modules. */
export function hasModuleSelection(): boolean {
  return configuredNames().length > 0;
}

export function getEnabledModules(): ReadonlySet<ModuleId> {
  const isAvailable = (id: ModuleId) => id !== 'ai' || isAiEnabled();
  if (!hasModuleSelection()) return new Set(MODULE_IDS.filter(isAvailable));
  const enabled = new Set<ModuleId>();
  const enable = (id: ModuleId) => {
    if (enabled.has(id) || !isAvailable(id)) return;
    enabled.add(id);
    MODULES[id].requires.forEach(enable);
  };
  configuredNames().filter(isModuleId).forEach(enable);
  return enabled;
}

export function isModuleEnabled(id: ModuleId): boolean {
  return getEnabledModules().has(id);
}

/** False for a switched-off module and, under a selection, an unregistered path. */
export function isRouteEnabled(pathname: string): boolean {
  const owner = getRouteOwner(pathname);
  if (!hasModuleSelection()) return owner !== 'ai' || isAiEnabled();
  return owner === 'core' || (owner !== null && isModuleEnabled(owner));
}
