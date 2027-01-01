import { sendAdminEmail } from '@/lib/services/notification-monitoring';
import { createAdminClient } from '@/lib/supabase/admin';

import { sendDeletionRequestReminder } from './deletion-request-reminder';

jest.mock('server-only', () => ({}));
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/services/notification-monitoring', () => ({ sendAdminEmail: jest.fn() }));

const NOW = new Date('2027-01-31T06:00:00Z');
const mail = sendAdminEmail as jest.Mock;

/** Answers the count by the cutoff asked for: 30 days back = overdue, 23 = near or overdue. */
function arm(counts: Record<string, number>, error: { code: string } | null = null) {
  const query = {
    select: () => query,
    lte: (_column: string, cutoff: string) => {
      query.day = cutoff.slice(0, 10);
      return { not: async () => ({ count: error ? null : counts[query.day], error }) };
    },
    day: '',
  };
  (createAdminClient as jest.Mock).mockReturnValue({ from: () => query });
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.APP_URL = 'https://app.example.com';
});
afterAll(() => {
  delete process.env.APP_URL;
});

describe('deletion request reminder', () => {
  it('sends nothing when no request is near its term', async () => {
    arm({ '2027-01-01': 0, '2027-01-08': 0 });
    expect(await sendDeletionRequestReminder(NOW)).toMatchObject({ success: true, mailed: false });
    expect(mail).not.toHaveBeenCalled();
  });

  it('mails both counts and the link to the list', async () => {
    arm({ '2027-01-01': 2, '2027-01-08': 5 });
    expect(await sendDeletionRequestReminder(NOW)).toEqual({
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
    arm({ '2027-01-01': 0, '2027-01-08': 1 });
    await sendDeletionRequestReminder(NOW);
    expect(mail.mock.calls[0][0]).toBe('Account deletion requests due within 7 days: 1');
  });

  it('fails, so that a rerun tries again, when the requests cannot be counted', async () => {
    arm({}, { code: '57014' });
    await expect(sendDeletionRequestReminder(NOW)).rejects.toThrow();
    expect(mail).not.toHaveBeenCalled();
  });
});
