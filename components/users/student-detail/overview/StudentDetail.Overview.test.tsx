import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';

import { StudentDetailOverview } from './StudentDetail.Overview';

jest.mock('@/app/actions/teacher-student-links', () => ({
  assignStudentToTeacher: jest.fn(),
  endCollaboration: jest.fn(),
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: jest.fn(), push: jest.fn() }),
}));

const base = {
  studentId: 's1',
  lessons: [],
  practiceHistory: [],
  practiceSessions: [],
  now: Date.parse('2026-12-23T12:00:00Z'),
  nextLesson: null,
  canEdit: true,
  enabledFeatures: [],
  isAtRisk: false,
  canEndCollaboration: false,
  parent: null,
};
const collaborations = {
  loadFailed: false,
  links: [
    {
      id: 'l1',
      teacherId: 't1',
      teacherName: 'Anna Nowak',
      createdAt: '2026-12-01T10:00:00Z',
      endedAt: null,
    },
  ],
  teachers: [{ id: 't2', name: 'Jan Kowal' }],
};

describe('StudentDetailOverview — assigning teachers (OpenProject #4087, #4091)', () => {
  it('an admin sees the teachers card with assign and end controls', () => {
    renderPolish(<StudentDetailOverview {...base} collaborations={collaborations} />);
    expect(screen.getByTestId('student-collaboration-admin')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Przypisz' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Zakończ współpracę: Anna Nowak' })
    ).toBeInTheDocument();
  });

  it('a teacher (no collaborations loaded) sees none of them', () => {
    renderPolish(<StudentDetailOverview {...base} canEndCollaboration />);
    expect(screen.queryByTestId('student-collaboration-admin')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Przypisz' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    // Their own "End…" row is still there.
    expect(screen.getByTestId('student-collaboration')).toBeInTheDocument();
  });
});

describe('StudentDetailOverview — anonymised profile (OpenProject #4106)', () => {
  const parent = { linked: null, suggestedName: null, suggestedEmail: null };

  it('has no "schedule now", no parent card and no teacher assignment', () => {
    renderPolish(
      <StudentDetailOverview
        {...base}
        isAnonymized
        parent={parent}
        collaborations={collaborations}
      />
    );
    expect(screen.queryByTestId('student-next-lesson')).not.toBeInTheDocument();
    expect(screen.queryByText('Zaplanuj teraz')).not.toBeInTheDocument();
    expect(screen.queryByText('Rodzic lub opiekun')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Przypisz' })).not.toBeInTheDocument();
    // Ending an existing collaboration stays possible.
    expect(
      screen.getByRole('button', { name: 'Zakończ współpracę: Anna Nowak' })
    ).toBeInTheDocument();
  });

  it('keeps all of them for a normal profile', () => {
    renderPolish(
      <StudentDetailOverview {...base} parent={parent} collaborations={collaborations} />
    );
    expect(screen.getByTestId('student-next-lesson')).toBeInTheDocument();
    expect(screen.getByText('Rodzic lub opiekun')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Przypisz' })).toBeInTheDocument();
  });
});

describe('StudentDetailOverview — phone order (design v2 1f, OpenProject #4111)', () => {
  it('gives every card an order once the columns dissolve: next lesson, note, then the rest', () => {
    const { container } = renderPolish(
      <StudentDetailOverview {...base} canEndCollaboration collaborations={collaborations} />
    );
    const cards = Array.from(container.querySelectorAll('.max-md\\:contents > *'));
    expect(cards.length).toBeGreaterThan(3);
    const order = (el: Element) => /max-md:order-(\d)/.exec(el.className)?.[1];
    cards.forEach((el) => expect(order(el)).toBeDefined());
    expect(cards.map(order).filter((o) => o === '1' || o === '2')).toEqual(['1', '2']);
    expect(order(screen.getByTestId('student-collaboration-admin').closest('.min-w-0')!)).toBe('4');
  });
});
