/**
 * @jest-environment node
 */
import { updateStudentActivityStatus } from '@/lib/services/student-activity-service';
import { GET } from './route';

jest.mock('@/lib/services/student-activity-service', () => ({
  updateStudentActivityStatus: jest.fn(),
}));

const SECRET = 'test-cron-secret-update-status';
const request = (auth?: string) =>
  new Request('http://localhost/api/cron/update-student-status', {
    headers: auth ? { authorization: auth } : {},
  });

const RESULT = {
  processed: 3,
  activatedCount: 1,
  deactivatedCount: 1,
  failed: 0,
  activated: [],
  deactivated: [],
};

describe('GET /api/cron/update-student-status', () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.CRON_SECRET = SECRET;
    jest.mocked(updateStudentActivityStatus).mockResolvedValue(RESULT);
  });

  afterAll(() => {
    process.env.CRON_SECRET = originalSecret;
  });

  it('refuses a call without the cron secret and runs nothing', async () => {
    const res = await GET(request());
    expect(res.status).toBe(401);
    expect(updateStudentActivityStatus).not.toHaveBeenCalled();
  });

  it('refuses a wrong secret', async () => {
    const res = await GET(request('Bearer not-the-secret'));
    expect(res.status).toBe(401);
    expect(updateStudentActivityStatus).not.toHaveBeenCalled();
  });

  it('returns the counts of a successful run', async () => {
    const res = await GET(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      success: true,
      processed: 3,
      activatedCount: 1,
      deactivatedCount: 1,
    });
  });

  it('answers 500 with a fixed sentence when the run fails', async () => {
    jest
      .mocked(updateStudentActivityStatus)
      .mockRejectedValue(new Error('Failed to fetch students: relation "x" does not exist'));
    const res = await GET(request(`Bearer ${SECRET}`));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body).toMatchObject({ success: false, error: 'Internal server error' });
    expect(JSON.stringify(body)).not.toContain('relation');
  });
});

describe('GET /api/cron/update-student-status with writes that failed', () => {
  const originalSecret = process.env.CRON_SECRET;

  afterAll(() => {
    process.env.CRON_SECRET = originalSecret;
  });

  it('reports the run as failed and keeps the counts', async () => {
    process.env.CRON_SECRET = 'partial';
    jest.mocked(updateStudentActivityStatus).mockResolvedValue({ ...RESULT, failed: 2 });

    const res = await GET(
      new Request('http://localhost/api/cron', { headers: { authorization: 'Bearer partial' } })
    );

    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toMatchObject({
      success: false,
      error: '2 of 3 status updates failed',
      processed: 3,
    });
  });
});
