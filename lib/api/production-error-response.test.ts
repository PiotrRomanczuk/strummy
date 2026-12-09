import { databaseError, productionErrorResponse } from './production-error-response';

describe('databaseError', () => {
  it('names the database failures the views can explain', () => {
    expect(databaseError({ code: '23505', message: 'dup' }).code).toBe('conflict');
    expect(databaseError({ code: 'PGRST116' }).code).toBe('notFound');
    expect(databaseError({ code: '23503' }).code).toBe('notFound');
  });

  it('hides any other database text behind serverError', () => {
    expect(databaseError({ code: '42P01', message: 'relation missing' })).toEqual({
      code: 'serverError',
      status: 500,
      error: 'Internal server error',
    });
  });
});

describe('productionErrorResponse', () => {
  it('answers { error, code } with the status of the code', async () => {
    const response = productionErrorResponse('forbidden');
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'Forbidden', code: 'forbidden' });
  });

  it('takes a ready failure as well', async () => {
    const response = productionErrorResponse(databaseError({ code: '23505' }));
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({ error: 'Already exists', code: 'conflict' });
  });
});
