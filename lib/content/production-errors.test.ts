import { productionError, productionErrorCode } from './production-errors';

describe('productionError', () => {
  it('pairs each code with its status and a fixed text', () => {
    expect(productionError('conflict')).toEqual({
      code: 'conflict',
      status: 409,
      error: 'Already exists',
    });
    expect(productionError('demoAccount').status).toBe(403);
  });
});

describe('productionErrorCode', () => {
  it('reads a known code from the body', () => {
    expect(productionErrorCode(400, { error: 'x', code: 'invalidInput' })).toBe('invalidInput');
  });

  it('falls back to the status for gate answers without a code', () => {
    expect(productionErrorCode(401, { error: 'Unauthorized' })).toBe('unauthorized');
    expect(productionErrorCode(403, null)).toBe('forbidden');
    expect(productionErrorCode(404, {})).toBe('notFound');
    expect(productionErrorCode(500, { code: 'made-up' })).toBe('serverError');
  });
});
