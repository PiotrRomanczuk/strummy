/**
 * menuConfig.test — locks the sidebar scope.
 *
 * The sidebar is trimmed to the core loop plus the
 * features that have been individually verified: Calendar, the AI assistant
 * Theory and — for students — Repertoire. The tool pages (Exercises, Fretboard, Skills,
 * My Skills) are out since 2026-12-29, behind SHOW_TOOL_PAGES.
 *
 * Everything still on the hidden list is either a "Coming soon" stub or would
 * render empty. This test fails if one of those leaks back into nav.
 *
 * Practice Log is the exception that proves the rule: it sits behind
 * SHOW_PRACTICE_FEATURES rather than the static list, so it moves between the
 * two arrays below whenever that flag flips. It is on since 2026-08-19.
 */
import { getMenuGroups } from '@/components/navigation/menu.constants';

const mockFlags = { toolPages: false };
jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  get SHOW_TOOL_PAGES() {
    return mockFlags.toolPages;
  },
}));

function itemIds(groups: ReturnType<typeof getMenuGroups>): string[] {
  return groups.flatMap((g) => g.items.map((i) => i.id));
}

// AI Chat is reached from inside the AI Assistant page, so it left the teacher nav.
const TEACHER_ITEMS = ['lessons', 'songs', 'assignments', 'students', 'calendar', 'ai', 'theory'];

const STUDENT_ITEMS = [
  'my-lessons',
  'my-songs',
  'my-assignments',
  'repertoire',
  'theory',
  // On at SHOW_PRACTICE_FEATURES since 2026-08-19 (see lib/config/features.ts).
  // Move back to HIDDEN if that flag ever goes off again.
  'practice',
];

/** Parked tools and flagged-off surfaces that must not appear in nav. */
const HIDDEN = ['logs', 'exercises', 'fretboard', 'skills', 'practice-tools', 'my-skills'];

describe('menuConfig — sidebar scope', () => {
  it('admin sidebar shows the teaching items, verified tools and the admin logs', () => {
    const ids = itemIds(getMenuGroups({ isAdmin: true, isTeacher: true, isStudent: false }));
    expect(ids.sort()).toEqual(
      [
        ...TEACHER_ITEMS,
        'logs',
        'import-logs',
        'recording-path',
        'repertoire-stats',
        'teacher-leads',
      ].sort()
    );
  });

  it('teacher (non-admin) sees the same set minus the admin logs', () => {
    const ids = itemIds(getMenuGroups({ isAdmin: false, isTeacher: true, isStudent: false }));
    expect(ids.sort()).toEqual([...TEACHER_ITEMS].sort());
  });

  it('student sidebar shows learning items plus repertoire', () => {
    const ids = itemIds(getMenuGroups({ isAdmin: false, isTeacher: false, isStudent: true }));
    expect(ids.sort()).toEqual([...STUDENT_ITEMS].sort());
  });

  it('no stub or empty surface appears in any role sidebar', () => {
    const teacher = itemIds(getMenuGroups({ isAdmin: false, isTeacher: true, isStudent: false }));
    const student = itemIds(getMenuGroups({ isAdmin: false, isTeacher: false, isStudent: true }));
    for (const hidden of HIDDEN) {
      expect(teacher).not.toContain(hidden);
      expect(student).not.toContain(hidden);
    }
  });

  it('a parent sees no Theory', () => {
    const flags = { isAdmin: false, isTeacher: false, isStudent: false, isParent: true };
    expect(itemIds(getMenuGroups(flags))).toEqual([]);
  });

  it('empty groups are dropped (no group with zero items)', () => {
    const groups = getMenuGroups({ isAdmin: true, isTeacher: true, isStudent: false });
    for (const g of groups) expect(g.items.length).toBeGreaterThan(0);
  });
});

describe('menuConfig — every item has a Nav label', () => {
  // The sidebar renders t(`Nav.${id}`); a missing key is a render-time throw in
  // next-intl, so one forgotten label takes the whole dashboard down for that
  // role (caught only by E2E on 2026-10-21, for `data-quality`). Checked with the
  // tool pages on, so a label cannot go missing while they are hidden.
  beforeEach(() => {
    mockFlags.toolPages = true;
  });
  afterEach(() => {
    mockFlags.toolPages = false;
  });
  const ROLE_FLAGS = [
    { isAdmin: true, isTeacher: true, isStudent: false },
    { isAdmin: false, isTeacher: true, isStudent: false },
    { isAdmin: false, isTeacher: false, isStudent: true },
  ];

  it.each(['en', 'pl'])('%s', (locale) => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nav = require(`../../../messages/${locale}.json`).Nav as Record<string, string>;
    const ids = new Set(ROLE_FLAGS.flatMap((flags) => itemIds(getMenuGroups(flags))));
    const missing = [...ids].filter((id) => !nav[id]);
    expect(missing).toEqual([]);
  });
});
