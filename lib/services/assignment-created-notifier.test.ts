import { queueNotification } from '@/lib/services/notification-service';

import { notifyAssignmentCreated } from './assignment-created-notifier';

jest.mock('@/lib/services/notification-service', () => ({ queueNotification: jest.fn() }));

const homework = {
  id: 'a1',
  title: 'Wonderwall',
  description: 'Czysto, 80 bpm',
  due_date: '2027-01-01',
  student_id: 's1',
  teacher: { full_name: 'Anna Nowak' },
  student: { full_name: 'Emma', locale: 'pl' },
};
const queued = () => jest.mocked(queueNotification).mock.calls[0][0];

beforeEach(() => jest.mocked(queueNotification).mockReset());

describe('notifyAssignmentCreated', () => {
  it('tells the student who gave them what, and by when', async () => {
    await notifyAssignmentCreated(homework);
    expect(queued()).toMatchObject({
      type: 'assignment_created',
      recipientUserId: 's1',
      entityType: 'assignment',
      entityId: 'a1',
      templateData: {
        studentName: 'Emma',
        teacherName: 'Anna Nowak',
        assignmentTitle: 'Wonderwall',
        assignmentDescription: 'Czysto, 80 bpm',
        dueDate: 'piątek, 1 stycznia 2027',
      },
    });
  });

  it.each([
    ['en', 'Friday, January 1, 2027'],
    [null, 'Friday, January 1, 2027'],
    ['de', 'Friday, January 1, 2027'],
  ])('writes the due date for a student whose language is %p', async (locale, dueDate) => {
    await notifyAssignmentCreated({ ...homework, student: { full_name: 'Emma', locale } });
    expect(queued().templateData.dueDate).toBe(dueDate);
  });

  it('sends no empty values when something is not known', async () => {
    await notifyAssignmentCreated({
      id: 'a1',
      title: 'Wonderwall',
      due_date: null,
      student_id: 's1',
    });
    const { assignmentTitle, assignmentLink, ...rest } = queued().templateData;
    expect([assignmentTitle, assignmentLink]).toEqual([
      'Wonderwall',
      expect.stringContaining('/dashboard/assignments/a1'),
    ]);
    expect(Object.values(rest)).toEqual(Object.values(rest).map(() => undefined));
  });

  it('never fails the save when the notice cannot be queued', async () => {
    jest.mocked(queueNotification).mockRejectedValue(new Error('queue down'));
    await expect(notifyAssignmentCreated(homework)).resolves.toBeUndefined();
  });
});
