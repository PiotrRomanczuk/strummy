import { readdirSync } from 'node:fs';
import { join } from 'node:path';

import { MODULE_IDS, getEnabledModules, getRouteOwner, isRouteEnabled } from '@/lib/config/modules';
import { getMenuGroups } from '@/components/navigation/menu.constants';

const mockFlags = { toolPages: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_TOOL_PAGES() {
    return mockFlags.toolPages;
  },
}));

const env = process.env as Record<string, string | undefined>;
const original = env.NEXT_PUBLIC_ENABLED_MODULES;

function select(value: string | undefined) {
  if (value === undefined) delete env.NEXT_PUBLIC_ENABLED_MODULES;
  else env.NEXT_PUBLIC_ENABLED_MODULES = value;
}

afterEach(() => select(original));

/** URL paths of every `fileName` under `app/<dir>`. */
function appRoutes(dir: string, fileName: string): string[] {
  return (readdirSync(join(process.cwd(), 'app', dir), { recursive: true }) as string[])
    .filter((file) => file === fileName || file.endsWith(`/${fileName}`))
    .map((file) => `/${dir}/${file}`.replace(`/${fileName}`, ''));
}

describe('route ownership', () => {
  const routes = [...appRoutes('dashboard', 'page.tsx'), ...appRoutes('api', 'route.ts')];

  it('finds the app routes', () => {
    expect(routes.length).toBeGreaterThan(100);
  });

  // A new page or route that nobody registered would 404 under a selection.
  it('gives every dashboard page and API route an owner', () => {
    expect(routes.filter((route) => getRouteOwner(route) === null)).toEqual([]);
  });

  it.each([
    ['/dashboard', 'core'],
    ['/sign-in', 'core'],
    ['/dashboard/users/1/edit', 'users'],
    ['/api/users/1', 'users'],
    ['/api/users/profile', 'core'],
    ['/api/student/lessons', 'lessons'],
    ['/dashboard/admin/debug', 'admin'],
    ['/dashboard/admin/repertoire-stats', 'repertoire'],
    ['/dashboard/songsheet', null],
  ])('%s belongs to %s', (path, owner) => {
    expect(getRouteOwner(path)).toBe(owner);
  });
});

describe('module selection', () => {
  it.each([undefined, '', ' , '])('runs every module when the variable is %p', (value) => {
    select(value);
    expect([...getEnabledModules()]).toEqual(MODULE_IDS);
    expect(isRouteEnabled('/dashboard/theory')).toBe(true);
    expect(isRouteEnabled('/dashboard/not-registered')).toBe(true);
  });

  it('leaves only the core with `none`', () => {
    select('none');
    expect(getEnabledModules().size).toBe(0);
    expect(isRouteEnabled('/dashboard')).toBe(true);
    expect(isRouteEnabled('/dashboard/settings')).toBe(true);
    expect(isRouteEnabled('/api/cron/dispatcher')).toBe(true);
    expect(isRouteEnabled('/dashboard/users')).toBe(false);
    expect(isRouteEnabled('/api/song')).toBe(false);
    expect(isRouteEnabled('/dashboard/not-registered')).toBe(false);
  });

  it('switches on what a module requires, and nothing else', () => {
    select(' Lessons ');
    expect([...getEnabledModules()].sort()).toEqual(['lessons', 'songs', 'users']);
  });

  it('ignores a misspelled module instead of opening everything', () => {
    select('usres');
    expect(getEnabledModules().size).toBe(0);
  });
});

describe('menu', () => {
  const teacherIds = () =>
    getMenuGroups({ isAdmin: false, isTeacher: true, isStudent: false }).flatMap((group) =>
      group.items.map((item) => item.id)
    );

  it('lists only the items of enabled modules', () => {
    select('none');
    expect(teacherIds()).toEqual([]);
    select('users,songs');
    expect(teacherIds()).toEqual(['songs', 'students']);
  });

  const TOOLS = ['exercises', 'fretboard', 'skills', 'practice-tools', 'my-skills'];
  const studentIds = () =>
    getMenuGroups({ isAdmin: false, isTeacher: false, isStudent: true }).flatMap((group) =>
      group.items.map((item) => item.id)
    );

  it('leaves the tool pages out for every role, and brings them back with the flag', () => {
    select(undefined);
    const shown = () => [...teacherIds(), ...studentIds()].filter((id) => TOOLS.includes(id));
    expect(shown()).toEqual([]);
    mockFlags.toolPages = true;
    expect(new Set(shown())).toEqual(new Set(TOOLS));
    mockFlags.toolPages = false;
  });

  it('keeps a tool page that was picked as a module: the menu is its only entrance', () => {
    select('fretboard');
    expect(teacherIds()).toEqual(['fretboard']);
    expect(studentIds()).toEqual(['fretboard']);
  });
});
