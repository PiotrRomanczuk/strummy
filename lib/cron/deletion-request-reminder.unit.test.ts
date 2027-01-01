import { sendAdminEmail } from '@/lib/services/notification-monitoring';

import { sendDeletionRequestReminder } from './deletion-request-reminder';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/services/notification-monitoring', () => ({ sendAdminEmail: jest.fn() }));

const NOW = new Date('2027-01-31T06:00:00Z');
const mail = sendAdminEmail as jest.Mock;

const remind = (overdue: number, dueSoon: number) =>
  sendDeletionRequestReminder(NOW, async () => ({ overdue, dueSoon }));

beforeEach(() => {
  jest.clearAllMocks();
  process.env.APP_URL = 'https://app.example.com';
});
afterAll(() => {
  delete process.env.APP_URL;
});

describe('deletion request reminder', () => {
  it('sends nothing when no request is near its term', async () => {
    expect(await remind(0, 0)).toMatchObject({ success: true, mailed: false });
    expect(mail).not.toHaveBeenCalled();
  });

  it('mails both counts and the link to the list', async () => {
    expect(await remind(2, 3)).toEqual({
      success: true,
      mailed: true,
      overdue: 2,
      dueSoon: 3,
    });
    const [subject, html] = mail.mock.calls[0];
    expect(subject).toBe('Account deletion requests past their term: 2');
    expect(html).toContain('<strong>2</strong>');
    expect(html).toContain('<strong>3</strong>');
    expect(html).toContain('https://app.example.com/dashboard/users/deletion-requests');
  });

  it('mails ahead of the term too', async () => {
    await remind(0, 1);
    expect(mail.mock.calls[0][0]).toBe('Account deletion requests due within 7 days: 1');
  });

  it('fails, so that a rerun tries again, when the requests cannot be counted', async () => {
    const failing = async () => {
      throw new Error('count failed');
    };
    await expect(sendDeletionRequestReminder(NOW, failing)).rejects.toThrow('count failed');
    expect(mail).not.toHaveBeenCalled();
  });
});
