/** One failing step must neither skip the other steps nor go unnoticed. */
import { cleanUpAll } from './clean-up';
import type { TwoTeacherFixture } from './seedTwoTeachers';

describe('cleanUpAll', () => {
  const deleteUser = jest.fn();
  const cleanup = jest.fn();
  const fx = {
    cleanup,
    service: { auth: { admin: { deleteUser } } },
  } as unknown as TwoTeacherFixture;

  beforeEach(() => {
    cleanup.mockReset().mockResolvedValue(undefined);
    deleteUser.mockReset().mockResolvedValue({ error: null });
  });

  it('runs every step and skips an account that was never made', async () => {
    const first = jest.fn().mockResolvedValue(undefined);
    await cleanUpAll(fx, [{ userId: 'u1' }, undefined], first);
    expect(first).toHaveBeenCalledTimes(1);
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(deleteUser.mock.calls).toEqual([['u1']]);
  });

  it('goes on after each failure and reports all of them', async () => {
    cleanup.mockRejectedValue(new Error('songs failed'));
    deleteUser.mockResolvedValueOnce({ error: { message: 'refused' } });
    const run = cleanUpAll(fx, [{ userId: 'u1' }, { userId: 'u2' }], () =>
      Promise.reject(new Error('keys failed'))
    );
    await expect(run).rejects.toThrow(
      'cleanup failed:\nkeys failed\nsongs failed\ndeleteUser u1: refused'
    );
    expect(deleteUser.mock.calls).toEqual([['u1'], ['u2']]);
  });
});
