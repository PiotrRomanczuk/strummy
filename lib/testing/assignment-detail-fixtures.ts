/** One assignment and its history, for the AssignmentDetail component tests. */
import type {
  AssignmentDetail,
  AssignmentHistoryEntry,
} from '@/lib/services/assignment-detail-queries';

/**
 * A due date that never arrives: a past-due open assignment reads as overdue, so
 * a real calendar date would turn these tests red on that day.
 */
const NEVER_DUE = '2099-12-31T12:00:00Z';

export const buildAssignment = (overrides: Partial<AssignmentDetail> = {}): AssignmentDetail => ({
  id: 'assignment-1',
  title: 'Barre chord drill',
  description: 'Practice the F major shape up and down the neck.',
  status: 'not_started',
  dueDate: NEVER_DUE,
  teacherId: 'teacher-1',
  studentId: 'student-1',
  studentName: 'Emma Stone',
  studentEmail: 'emma@example.com',
  teacherName: 'Sarah Teacher',
  song: { id: 'song-1', title: 'Wonderwall', author: 'Oasis', chords: null },
  lesson: { id: 'lesson-1', scheduledAt: '2026-07-20T10:00:00Z' },
  checklist: [],
  chordDrill: null,
  chordDrillResult: null,
  dailyTargetMinutes: 10,
  submissionType: 'self_report',
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-07-01T00:00:00Z',
  ...overrides,
});

export const buildHistory = (): AssignmentHistoryEntry[] => [
  { id: 'h1', changeType: 'created', label: 'Created', changedAt: '2026-07-01T09:00:00Z' },
  {
    id: 'h2',
    changeType: 'status_changed',
    label: 'Status changed to in progress',
    changedAt: '2026-07-05T09:00:00Z',
  },
];
