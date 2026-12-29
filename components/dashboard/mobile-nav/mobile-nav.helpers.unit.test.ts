import {
  getMobileNav,
  getPageTitleId,
  hidesMobileNav,
  showsPrimaryAction,
} from './mobile-nav.helpers';
import { getSidebarGroups, type RoleFlags } from '../sidebar/sidebar.helpers';

const TEACHER: RoleFlags = { isAdmin: false, isTeacher: true, isStudent: false };
const ADMIN: RoleFlags = { isAdmin: true, isTeacher: false, isStudent: false };
const STUDENT: RoleFlags = { isAdmin: false, isTeacher: false, isStudent: true };
const PARENT: RoleFlags = { isAdmin: false, isTeacher: false, isStudent: false, isParent: true };

const ROLES: Array<[string, RoleFlags, string[]]> = [
  ['teacher', TEACHER, ['home', 'lessons', 'songs', 'students']],
  ['admin', ADMIN, ['home', 'lessons', 'songs', 'students']],
  ['student', STUDENT, ['home', 'my-lessons', 'my-assignments', 'repertoire']],
];

describe('getMobileNav', () => {
  it.each(ROLES)('%s: bar holds the four designed items', (_name, roles, ids) => {
    expect(getMobileNav(roles).primary.map((i) => i.id)).toEqual(ids);
  });

  it.each(ROLES)('%s: "More" never repeats a bar item', (_name, roles) => {
    const { primary, more } = getMobileNav(roles);
    const barIds = new Set(primary.map((i) => i.id));
    expect(more.flatMap((g) => g.items).some((i) => barIds.has(i.id))).toBe(false);
  });

  it.each(ROLES)('%s: every menu item is reachable in at most 2 taps', (_name, roles) => {
    const { primary, more } = getMobileNav(roles);
    const reachable = new Set([...primary, ...more.flatMap((g) => g.items)].map((i) => i.id));
    const all = getSidebarGroups(roles).flatMap((g) => g.items);
    expect(all.length).toBeGreaterThan(0);
    for (const item of all) expect(reachable.has(item.id)).toBe(true);
  });

  it.each(ROLES)('%s: "More" does not offer Theory', (_name, roles) => {
    const ids = getMobileNav(roles).more.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).not.toContain('theory');
  });

  it('teacher "More" holds the rest of the teaching menu', () => {
    const ids = getMobileNav(TEACHER).more.flatMap((g) => g.items.map((i) => i.id));
    expect(ids).toEqual(expect.arrayContaining(['assignments', 'calendar']));
  });

  it('parent falls back to the dashboard alone, with an empty "More"', () => {
    const { primary, more } = getMobileNav(PARENT);
    expect(primary.map((i) => i.id)).toEqual(['home']);
    expect(more).toEqual([]);
  });
});

describe('getPageTitleId', () => {
  it('resolves the active menu item, preferring the most specific path', () => {
    expect(getPageTitleId('/dashboard', TEACHER)).toBe('home');
    expect(getPageTitleId('/dashboard/lessons/42', TEACHER)).toBe('lessons');
    expect(getPageTitleId('/dashboard/ai/chat', TEACHER)).toBe('ai');
  });

  it('titles pages that are not menu items', () => {
    expect(getPageTitleId('/dashboard/notifications', STUDENT)).toBe('notifications');
    expect(getPageTitleId('/dashboard/settings', STUDENT)).toBe('settings');
    // #3755: these read just "Strummy" before.
    expect(getPageTitleId('/dashboard/billing', TEACHER)).toBe('billing');
    expect(getPageTitleId('/dashboard/tasks', TEACHER)).toBe('tasks');
    expect(getPageTitleId('/dashboard/calendar', STUDENT)).toBe('calendar');
    expect(getPageTitleId('/dashboard/practice', TEACHER)).toBe('practice');
    // Hidden from the menu (SHOW_TOOL_PAGES), still open by address.
    expect(getPageTitleId('/dashboard/exercises', TEACHER)).toBe('exercises');
    expect(getPageTitleId('/dashboard/fretboard', STUDENT)).toBe('fretboard');
    expect(getPageTitleId('/dashboard/skills/chord-quiz', STUDENT)).toBe('practice-tools');
    expect(getPageTitleId('/dashboard/my-skills', STUDENT)).toBe('my-skills');
  });

  it('returns null for unknown paths', () => {
    expect(getPageTitleId('/dashboard/unknown', STUDENT)).toBeNull();
  });
});

describe('showsPrimaryAction', () => {
  it('shows only on the dashboard home and the lessons list', () => {
    expect(showsPrimaryAction('/dashboard')).toBe(true);
    expect(showsPrimaryAction('/dashboard/lessons')).toBe(true);
    expect(showsPrimaryAction('/dashboard/lessons/new')).toBe(false);
    expect(showsPrimaryAction('/dashboard/songs')).toBe(false);
  });
});

describe('hidesMobileNav', () => {
  it('steps aside on screens with their own bottom bar', () => {
    expect(hidesMobileNav('/dashboard/songs/new')).toBe(true);
    expect(hidesMobileNav('/dashboard/songs/abc-123/edit')).toBe(true);
    expect(hidesMobileNav('/dashboard/ai/chat')).toBe(true);
  });

  it('stays everywhere else', () => {
    expect(hidesMobileNav('/dashboard')).toBe(false);
    expect(hidesMobileNav('/dashboard/songs')).toBe(false);
    expect(hidesMobileNav('/dashboard/songs/abc-123')).toBe(false);
    expect(hidesMobileNav('/dashboard/lessons/new')).toBe(false);
    expect(hidesMobileNav(null)).toBe(false);
  });
});
