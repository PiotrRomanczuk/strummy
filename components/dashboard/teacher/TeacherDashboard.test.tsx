/**
 * Shell-level render coverage for TeacherDashboard — the Claude Design teacher
 * dashboard composing TeacherGreeting, TeacherDaySpine, NeedsAttentionCard,
 * WeekDensityCard, WeekCompareCard, StudioRosterCard and SongLibraryCard, plus
 * the phone-only TeacherMobileTop/DashboardMobileHeader.
 *
 * jsdom applies no media queries, so the phone and desktop compositions both
 * render. Desktop-only assertions are scoped to the `.ui-grid-hero` section or
 * use `getAllBy*` where a name legitimately appears in both.
 *
 * @see components/dashboard/teacher/TeacherDashboard.tsx
 */
import React from 'react';
import { fireEvent, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { TeacherDashboard } from './TeacherDashboard';

/** Practice is on in the app; mocked mutably so the switched-off cases can turn it off. */
jest.mock('@/lib/config/features', () => ({ SHOW_PRACTICE_FEATURES: true }));
const featuresMock = jest.requireMock('@/lib/config/features') as {
  SHOW_PRACTICE_FEATURES: boolean;
};

beforeEach(() => {
  featuresMock.SHOW_PRACTICE_FEATURES = true;
});

import type {
  AtRiskStudent,
  OverdueAssignmentRow,
  Utilization,
  WeekDensityDay,
} from '@/lib/services/teacher-dashboard-backfill-queries';
import type {
  LibrarySong,
  StudioStudent,
  WeekComparison,
} from '@/lib/services/teacher-dashboard-studio-queries';
import type { DayLesson } from '@/lib/services/teacher-dashboard-queries';
import type { UnclaimedStudent } from '@/lib/services/teacher-dashboard-accounts-queries';
import type { StudentToInvite } from '@/lib/services/teacher-invite-queries';

// The card's own test presses the button; the actions module must not load here.
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: jest.fn(),
  sendUserInvite: jest.fn(),
}));

// Local time components (not a 'Z' ISO literal) so greetingFor()/getHours()
// behave the same regardless of the machine/CI timezone running the suite.
const NOW = new Date(2026, 6, 20, 14, 5, 0);

const LESSONS: DayLesson[] = [
  {
    id: 'lesson-1',
    scheduledAt: new Date(2026, 6, 20, 15, 0, 0).toISOString(),
    status: 'scheduled',
    title: null,
    studentId: 'student-emma',
    studentName: 'Emma Stone',
    studentEmail: 'emma@example.com',
    studentLevel: 'beginner',
    studentColor: null,
    durationMinutes: 45,
    songs: [{ songId: 'song-halleluja', title: 'Hallelujah', songKey: 'C' }],
  },
];

const AT_RISK: AtRiskStudent[] = [
  {
    studentId: 'student-liam',
    name: 'Liam Fox',
    email: 'liam@example.com',
    lastPracticedAt: new Date(2026, 6, 1).toISOString(),
    daysSincePractice: 19,
  },
];

const OVERDUE_ASSIGNMENTS: OverdueAssignmentRow[] = [
  {
    id: 'assign-1',
    title: 'Practice scales',
    dueDate: new Date(2026, 6, 15, 14, 5, 0).toISOString(),
    studentName: 'Noah Bell',
    studentEmail: 'noah@example.com',
  },
];

const WEEK_DENSITY: WeekDensityDay[] = [
  { weekday: 'Mon', count: 2, date: '2026-07-20', isToday: true },
  { weekday: 'Tue', count: 0, date: '2026-07-21', isToday: false },
  { weekday: 'Wed', count: 1, date: '2026-07-22', isToday: false },
  { weekday: 'Thu', count: 3, date: '2026-07-23', isToday: false },
  { weekday: 'Fri', count: 0, date: '2026-07-24', isToday: false },
  { weekday: 'Sat', count: 0, date: '2026-07-25', isToday: false },
  { weekday: 'Sun', count: 0, date: '2026-07-26', isToday: false },
];

const UTILIZATION: Utilization = { bookedHours: 4.5, nominalHours: 40, pct: 11 };

const ROSTER: { total: number; rows: StudioStudent[] } = {
  total: 12,
  rows: [
    {
      studentId: 'student-ivy',
      name: 'Ivy Chen',
      email: 'ivy@example.com',
      color: null,
      level: 'intermediate',
      songs: 5,
      masteredPct: 40,
      daysSincePractice: 2,
      health: 'good',
      nextLessonAt: null,
    },
    {
      studentId: 'student-abe',
      name: 'Abe Lane',
      email: 'abe@example.com',
      color: null,
      level: null,
      songs: 1,
      masteredPct: 0,
      daysSincePractice: null,
      health: 'at_risk',
      nextLessonAt: null,
    },
  ],
};

const COMPARE: WeekComparison = {
  teachingHours: { curr: 4.5, prev: 3 },
  practiceHours: { curr: 2, prev: 3.5 },
  songsAssigned: { curr: 4, prev: 4 },
};

const LIBRARY: { total: number; songs: LibrarySong[] } = {
  total: 87,
  songs: [
    {
      id: 'song-hotel-california',
      title: 'Hotel California',
      author: 'Eagles',
      key: 'Bm',
      capo: 7,
      learners: 3,
    },
  ],
};

const baseProps = {
  fullName: 'Sarah Connor',
  email: 'sarah@example.com',
  now: NOW,
  lessons: LESSONS,
  atRisk: AT_RISK,
  overdueAssignments: OVERDUE_ASSIGNMENTS,
  weekDensity: WEEK_DENSITY,
  utilization: UTILIZATION,
  roster: ROSTER,
  compare: COMPARE,
  library: LIBRARY,
  hasAnyLesson: true,
};

type Overrides = Partial<typeof baseProps> & {
  unclaimed?: UnclaimedStudent[];
  toInvite?: StudentToInvite[];
};
const renderDashboard = (overrides: Overrides = {}) =>
  renderServerTree(<TeacherDashboard {...baseProps} {...overrides} />);

/** A student without an account, reachable at an address. */
const MIA: UnclaimedStudent = {
  studentId: 'student-mia',
  name: 'Mia Ruiz',
  inviteAddress: 'mia@example.com',
  isResend: false,
  state: 'not_invited',
};

/** The desktop day spine + side column. */
const heroGrid = () => document.querySelector('.ui-grid-hero') as HTMLElement;

/** The phone keeps its own list of flags, with the count in the heading. */
const phoneFlags = (count: number) => {
  const heading = screen.getByText(`Needs attention · ${count}`);
  const list = within(heading.closest('section') as HTMLElement);
  return list.getAllByRole('link').map((link) => link.textContent);
};

describe('TeacherDashboard', () => {
  it('greets the teacher by first name with today’s lesson summary', async () => {
    await renderDashboard({ atRisk: [] });

    expect(
      screen.getByRole('heading', { level: 1, name: /Good afternoon,\s*Sarah\s*\./ })
    ).toBeInTheDocument();
    expect(screen.getByText('1 lesson')).toBeInTheDocument();
    expect(screen.getByText(/today · 45m of teaching\./)).toBeInTheDocument();
    // Phone header ("Hi, Sarah") renders alongside — media queries don't apply in jsdom.
    expect(screen.getAllByText('Sarah').length).toBeGreaterThanOrEqual(2);
  });

  it('offers assignments, a new lesson and a new student, the last two on the phone too', async () => {
    await renderDashboard();

    expect(screen.getByRole('link', { name: 'Assignments' })).toHaveAttribute(
      'href',
      '/dashboard/assignments'
    );
    // Once in the greeting, once in the phone stack (jsdom renders both).
    const hrefsOf = (name: string) =>
      screen.getAllByRole('link', { name }).map((link) => link.getAttribute('href'));
    expect(hrefsOf('+ New lesson')).toEqual(Array(2).fill('/dashboard/lessons/new'));
    expect(hrefsOf('+ Add student')).toEqual(Array(2).fill('/dashboard/users/new'));
  });

  it('turns the greeting into a practice insight about the most at-risk student', async () => {
    await renderDashboard();

    expect(screen.getByText(/hasn’t practiced in 19 days/)).toBeInTheDocument();
    expect(screen.queryByText('1 lesson')).not.toBeInTheDocument();
  });

  it('renders today’s schedule with the lesson in TeacherDaySpine', async () => {
    await renderDashboard();
    const spine = within(heroGrid());

    expect(spine.getByText('Today’s schedule')).toBeInTheDocument();
    expect(spine.getByText('Emma Stone')).toBeInTheDocument();
    expect(spine.getByText('C · Hallelujah')).toBeInTheDocument();
    expect(spine.getByText('· beginner')).toBeInTheDocument();
    // The 3pm lesson is the next one at 2:05pm.
    expect(spine.getByText('Prep →')).toBeInTheDocument();

    expect(spine.getByText('Emma Stone').closest('a')).toHaveAttribute(
      'href',
      '/dashboard/lessons/lesson-1'
    );
  });

  it('shows "Nothing booked" in the day spine when there are no lessons', async () => {
    await renderDashboard({ atRisk: [], lessons: [] });

    expect(within(heroGrid()).getByText('Nothing booked')).toBeInTheDocument();
    expect(screen.getByText(/No lessons on your books today\./)).toBeInTheDocument();
  });

  // "At risk" means nothing but days-since-practice, so those flags go dark
  // with the rest of practice; overdue homework still raises a flag.
  describe('with practice switched off', () => {
    beforeEach(() => {
      featuresMock.SHOW_PRACTICE_FEATURES = false;
    });

    it('greets with the lesson summary, even with a student at risk', async () => {
      await renderDashboard();

      expect(screen.getByText('1 lesson')).toBeInTheDocument();
      expect(screen.queryByText(/hasn’t practiced/)).not.toBeInTheDocument();
    });

    it('flags only overdue homework in Needs attention', async () => {
      await renderDashboard();
      const grid = within(heroGrid());

      expect(grid.getByText('Needs attention')).toBeInTheDocument();
      expect(grid.getByText('Noah Bell')).toBeInTheDocument();
      expect(phoneFlags(1)).toEqual([expect.stringContaining('Noah Bell')]);
      expect(screen.queryByText('Liam Fox')).not.toBeInTheDocument();
    });

    it('still offers to invite a student without an account', async () => {
      await renderDashboard({ unclaimed: [MIA] });

      expect(screen.getByRole('button', { name: 'Invite →' })).toBeInTheDocument();
    });
  });

  it('opens an overdue assignment from its flag and offers to mail the student', async () => {
    await renderDashboard();
    const grid = within(heroGrid());

    expect(grid.getByText('Assignment overdue 5 days').closest('a')).toHaveAttribute(
      'href',
      '/dashboard/assignments/assign-1'
    );
    const row = grid.getByText('Noah Bell').closest('[data-testid="attention-row"]') as HTMLElement;
    expect(within(row).getByRole('link', { name: 'Reach out' })).toHaveAttribute(
      'href',
      'mailto:noah@example.com'
    );
  });

  it('offers no "Reach out" for a student without an address', async () => {
    await renderDashboard({
      atRisk: [],
      overdueAssignments: [{ ...OVERDUE_ASSIGNMENTS[0], studentEmail: null }],
    });
    const grid = within(heroGrid());

    expect(grid.getByText('Noah Bell')).toBeInTheDocument();
    expect(grid.queryByRole('link', { name: 'Reach out' })).not.toBeInTheDocument();
  });

  it('adds practice gaps to Needs attention, on the desktop and on the phone', async () => {
    await renderDashboard();
    const grid = within(heroGrid());

    expect(grid.getByText('Liam Fox')).toBeInTheDocument();
    expect(grid.getByText('No practice logged in 19 days')).toBeInTheDocument();
    expect(grid.getByText('2 flags · 2 students')).toBeInTheDocument();
    // A practice gap opens the student's profile.
    expect(grid.getByText('No practice logged in 19 days').closest('a')).toHaveAttribute(
      'href',
      '/dashboard/users/student-liam'
    );
    expect(phoneFlags(2)).toEqual([
      expect.stringContaining('Liam Fox'),
      expect.stringContaining('Noah Bell'),
    ]);
  });

  describe('students who have not claimed their account', () => {
    it('are on their own card, once, also right after a payment', async () => {
      await renderDashboard({ unclaimed: [MIA], toInvite: [{ studentId: MIA.studentId }] });

      expect(screen.getAllByText('Mia Ruiz')).toHaveLength(1);
      expect(screen.getByTestId('unclaimed-row')).toHaveTextContent(
        'Paid, not invited yet — invite to Strummy'
      );
      const flags = screen.getAllByTestId('attention-row').map((r) => r.textContent);
      expect(flags).toEqual([
        expect.stringContaining('Liam Fox'),
        expect.stringContaining('Noah Bell'),
      ]);
    });

    it('take no room when there are none', async () => {
      await renderDashboard();
      expect(screen.queryByTestId('unclaimed-students')).not.toBeInTheDocument();
    });
  });

  describe('the plan of the day', () => {
    const dayWith = async (unclaimed: UnclaimedStudent[]) => {
      const lesson: DayLesson = {
        ...LESSONS[0],
        studentId: MIA.studentId,
        studentName: MIA.name,
        studentLevel: null,
      };
      await renderDashboard({ lessons: [lesson], unclaimed });
      return within(heroGrid()).getByTestId('spine-lesson');
    };

    it('does not call a student without an account "practising"', async () => {
      const block = await dayWith([MIA]);
      expect(block).toHaveTextContent('no account yet');
      expect(block).not.toHaveTextContent('practising');
    });

    it('still does for a student who claimed theirs', async () => {
      expect(await dayWith([])).toHaveTextContent('practising');
    });
  });

  it('hides the Needs attention card when there is nothing to flag', async () => {
    await renderDashboard({ atRisk: [], overdueAssignments: [] });

    expect(within(heroGrid()).queryByText('Needs attention')).not.toBeInTheDocument();
  });

  it('renders week density with the week totals', async () => {
    await renderDashboard();

    expect(screen.getByText('Week 30 · density')).toBeInTheDocument();
    expect(screen.getByText('JUL 20–26')).toBeInTheDocument();
    expect(screen.getByText('6 LESSONS · 4.5h TEACHING · 11% UTILIZATION')).toBeInTheDocument();
  });

  it('compares this week with last', async () => {
    await renderDashboard();

    expect(screen.getByText('This week vs last')).toBeInTheDocument();
    expect(screen.getByText('Teaching hours')).toBeInTheDocument();
    expect(screen.getByText('+1.5')).toBeInTheDocument();
    expect(screen.getByText('-1.5')).toBeInTheDocument();
    expect(screen.getByText('+0')).toBeInTheDocument();
  });

  it('renders the studio roster linking to each student', async () => {
    await renderDashboard();

    expect(screen.getByText('12 active students')).toBeInTheDocument();
    expect(screen.getByText('Ivy Chen').closest('a')).toHaveAttribute(
      'href',
      '/dashboard/users/student-ivy'
    );
    expect(screen.getByText(/5 songs/)).toBeInTheDocument();
    expect(screen.getByText(/2d ago/)).toBeInTheDocument();
    expect(screen.getByText(/no practice/)).toBeInTheDocument();
  });

  it('sorts the roster by health, then most recent practice, then A–Z', async () => {
    await renderDashboard();
    const hrefs = () =>
      screen.getAllByTestId('roster-row').map((row) => row.getAttribute('href') ?? '');
    const ivy = '/dashboard/users/student-ivy';
    const abe = '/dashboard/users/student-abe';

    expect(hrefs()).toEqual([abe, ivy]);
    fireEvent.click(screen.getByRole('button', { name: 'Recent' }));
    expect(hrefs()).toEqual([ivy, abe]);
    fireEvent.click(screen.getByRole('button', { name: 'A–Z' }));
    expect(screen.getByRole('button', { name: 'A–Z' })).toHaveAttribute('aria-pressed', 'true');
    expect(hrefs()).toEqual([abe, ivy]);
  });

  it('shows six studio rows at most and links to all students', async () => {
    const many = Array.from({ length: 9 }, (_, i) => ({
      ...ROSTER.rows[0],
      studentId: `student-${i}`,
      name: `Student ${i}`,
    }));
    await renderDashboard({ roster: { total: 9, rows: many } });

    expect(screen.getAllByTestId('roster-row')).toHaveLength(6);
    expect(screen.getByRole('link', { name: 'All students (9) →' })).toHaveAttribute(
      'href',
      '/dashboard/users'
    );
  });

  it('has no Today / Week / Month tabs, only a link to the calendar', async () => {
    await renderDashboard();
    const spine = within(heroGrid());

    expect(spine.queryByRole('link', { name: 'Month' })).not.toBeInTheDocument();
    expect(spine.getByRole('link', { name: 'Open calendar →' })).toHaveAttribute(
      'href',
      '/dashboard/calendar'
    );
  });

  it('marks the current time as NOW and keeps a cancelled lesson out of the totals', async () => {
    const cancelled: DayLesson = {
      ...LESSONS[0],
      id: 'lesson-cx',
      scheduledAt: new Date(2026, 6, 20, 13, 0, 0).toISOString(),
      status: 'CANCELLED',
      studentId: 'student-cx',
      studentName: 'Cara Cancelled',
      songs: [],
    };
    await renderDashboard({ atRisk: [], lessons: [cancelled, ...LESSONS] });
    const spine = within(heroGrid());

    expect(spine.getByTestId('spine-now')).toHaveTextContent('NOW 2:05p');
    expect(spine.getByTestId('spine-lesson-cancelled')).toHaveTextContent('cancelled');
    // 1 active lesson of 45 min, not 2 / 90 min.
    expect(spine.getByText(/1 lesson · 45m teaching/)).toBeInTheDocument();
    expect(screen.getByText('1 lesson')).toBeInTheDocument();
    // The cancelled block carries no action; the next real lesson still gets "Prep".
    expect(spine.getAllByText('Prep →')).toHaveLength(1);
  });

  it('renders the song library quick-assign list', async () => {
    await renderDashboard();

    expect(screen.getByText('87 songs in your library')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open library →' })).toHaveAttribute(
      'href',
      '/dashboard/songs'
    );
    expect(screen.getByText('Hotel California').closest('a')).toHaveAttribute(
      'href',
      '/dashboard/songs/song-hotel-california'
    );
    expect(screen.getByText('3 assigned')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Assign' })).toHaveAttribute(
      'href',
      '/dashboard/songs/song-hotel-california#quick-assign'
    );
  });

  it('shows the next lesson as a hero in the phone composition', async () => {
    await renderDashboard();

    expect(screen.getByText('Next · in 55 min')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open lesson prep →' })).toHaveAttribute(
      'href',
      '/dashboard/lessons/lesson-1'
    );
    expect(screen.getByText('Today · 1 lesson')).toBeInTheDocument();
  });

  it('keeps a lesson under way as the phone hero ahead of the later one', async () => {
    const running = {
      id: 'lesson-run',
      scheduledAt: new Date(2026, 6, 20, 13, 45, 0).toISOString(),
      durationMinutes: 45,
      status: 'SCHEDULED',
      studentId: 'student-run',
      studentName: 'Rita Running',
      songs: [],
    };
    await renderDashboard({ lessons: [running, ...LESSONS] });

    expect(screen.getByText('Next · now')).toBeInTheDocument();
    expect(screen.queryByText('Next · in 55 min')).not.toBeInTheDocument();
  });

  describe('the first steps of a new teacher', () => {
    const newTeacher = { lessons: [], hasAnyLesson: false };
    const hrefs = (testId: string) =>
      within(screen.getByTestId(testId))
        .getAllByRole('link')
        .map((link) => link.getAttribute('href'));

    it('are to add a student and a lesson, also when the shared library is full', async () => {
      await renderDashboard({ ...newTeacher, roster: { total: 0, rows: [] } });

      expect(hrefs('new-studio')).toEqual(['/dashboard/users/new', '/dashboard/lessons/new']);
      expect(document.querySelector('.ui-grid-hero')).toBeNull();
      expect(screen.queryByText('This week vs last')).not.toBeInTheDocument();
    });

    it('come down to the lesson, in place of the empty day plan, once there is a student', async () => {
      await renderDashboard(newTeacher);

      expect(hrefs('first-lesson')).toEqual(['/dashboard/lessons/new']);
      expect(screen.queryByTestId('new-studio')).not.toBeInTheDocument();
      expect(screen.getByText('Ivy Chen')).toBeInTheDocument();
      expect(screen.queryByText('Today’s schedule')).not.toBeInTheDocument();
      expect(screen.queryByTestId('mobile-actions')).not.toBeInTheDocument();
      // Once: the phone stack that lists the same flag is not there.
      expect(screen.getAllByText('Noah Bell')).toHaveLength(1);
    });

    it.each([
      ['with students', ROSTER],
      ['whose students are all gone', { total: 0, rows: [] }],
    ])('are gone for a teacher who has had a lesson, %s', async (_who, roster) => {
      await renderDashboard({ lessons: [], roster, hasAnyLesson: true });

      expect(screen.queryByTestId('new-studio')).not.toBeInTheDocument();
      expect(screen.queryByTestId('first-lesson')).not.toBeInTheDocument();
      expect(heroGrid()).toBeInTheDocument();
    });
  });

  it('gives each empty card one message and one action', async () => {
    await renderDashboard({
      lessons: [],
      roster: { total: 0, rows: [] },
      library: { total: 12, songs: [] },
    });

    expect(screen.queryByTestId('new-studio')).not.toBeInTheDocument();
    expect(within(heroGrid()).getByText('No lessons today')).toBeInTheDocument();
    expect(screen.getByText('The studio is still empty')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: '+ Add student' })).toHaveLength(3);
    // 12 songs exist, none in learning: not "The library is empty" (#3754).
    expect(screen.getByText('No student is learning a song yet')).toBeInTheDocument();
    expect(screen.queryByText('The library is empty')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /All students/ })).not.toBeInTheDocument();
  });

  it('puts the confirmation bar and the day list on the phone, naming the cancelled lesson', async () => {
    const cancelled: DayLesson = {
      ...LESSONS[0],
      id: 'lesson-cx',
      scheduledAt: new Date(2026, 6, 20, 16, 0, 0).toISOString(),
      status: 'CANCELLED',
      studentName: 'Cara Cancelled',
    };
    await renderDashboard({ lessons: [LESSONS[0], cancelled], awaitingConfirmation: 2 });

    // Once in the phone stack, once in the desktop side column (jsdom renders both).
    expect(screen.getAllByTestId('awaiting-confirmation-card')).toHaveLength(2);
    const list = within(screen.getByText('Today · 1 lesson').closest('section') as HTMLElement);
    expect(list.getByRole('link', { name: /Cara Cancelled/ })).toHaveTextContent(
      'Cara Cancelled · cancelled'
    );
    expect(list.getByRole('link', { name: /Emma Stone/ })).not.toHaveTextContent('cancelled');
  });

  it('writes out the health of each studio student, not only a coloured dot', async () => {
    await renderDashboard();

    const [abe, ivy] = screen.getAllByTestId('roster-row');
    expect(within(abe).getByText('not practising · 1 song · no practice')).toBeInTheDocument();
    expect(
      within(ivy).getByText('practising · intermediate · 5 songs · 2d ago')
    ).toBeInTheDocument();
  });
});
