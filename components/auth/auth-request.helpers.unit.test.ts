import { answerOrError } from './auth-request.helpers';

describe('answerOrError', () => {
  it('hands the answer over unchanged', async () => {
    const answer = { success: true };
    await expect(answerOrError(Promise.resolve(answer))).resolves.toBe(answer);
  });

  it.each([
    ['a lost connection', new TypeError('Failed to fetch')],
    ['a server error page', new Error('An unexpected response was received from the server.')],
    ['a rejection without an error', undefined],
  ])(
    'turns %s into the sentence the forms translate, and logs the reason',
    async (_label, reason) => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);

      await expect(answerOrError(Promise.reject(reason))).resolves.toEqual({
        error: 'An unexpected error occurred',
      });
      expect(JSON.stringify(warn.mock.calls)).toContain(String(reason));
    }
  );
});
