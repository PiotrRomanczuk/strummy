import { z } from 'zod';
import { apiErrorResponse, dbErrorResponse, validationErrorResponse } from './error-response';
import {
  PG_CHECK_VIOLATION,
  PG_FOREIGN_KEY_VIOLATION,
  PG_INSUFFICIENT_PRIVILEGE,
  PG_NOT_NULL_VIOLATION,
  PG_UNIQUE_VIOLATION,
  PGRST_NO_ROWS,
  PGRST_TIMEOUT,
} from './pg-error-codes';

const mockError = jest.fn();
jest.mock('@/lib/logger', () => ({
  logger: { warn: jest.fn(), error: jest.fn(), info: jest.fn(), debug: jest.fn() },
  createLogger: () => ({
    error: (...args: unknown[]) => mockError(...args),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
  }),
}));

const RAW = 'duplicate key value violates unique constraint "songs_pkey" (secret detail)';

describe('apiErrorResponse', () => {
  it('returns { error } with the status', async () => {
    const res = apiErrorResponse('Nope', 418);
    expect(res.status).toBe(418);
    expect(await res.json()).toEqual({ error: 'Nope' });
  });

  it('adds details only when given', async () => {
    const res = apiErrorResponse('Bad', 400, { name: ['Required'] });
    expect(await res.json()).toEqual({ error: 'Bad', details: { name: ['Required'] } });
  });
});

describe('validationErrorResponse', () => {
  it('returns 400 with field errors in details', async () => {
    const parsed = z.object({ name: z.string().min(2), age: z.number() }).safeParse({ name: 'a' });
    if (parsed.success) throw new Error('expected failure');
    const res = validationErrorResponse(parsed.error);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation failed');
    expect(body.details.name).toHaveLength(1);
    expect(body.details.age).toHaveLength(1);
  });
});

describe('dbErrorResponse', () => {
  beforeEach(() => mockError.mockClear());

  it.each([
    [PG_UNIQUE_VIOLATION, 409, 'This record already exists'],
    [PG_FOREIGN_KEY_VIOLATION, 409, 'Cannot delete - this record is referenced by other data'],
    [PG_NOT_NULL_VIOLATION, 400, 'Required field is missing'],
    [PG_CHECK_VIOLATION, 400, 'An unexpected error occurred'],
    [PG_INSUFFICIENT_PRIVILEGE, 403, 'You do not have permission to perform this action'],
    [PGRST_NO_ROWS, 404, 'Record not found'],
    [PGRST_TIMEOUT, 500, 'An unexpected error occurred'],
    ['XX999', 500, 'An unexpected error occurred'],
  ])('maps code %s to %i', async (code, status, message) => {
    const res = dbErrorResponse({ code, message: RAW });
    expect(res.status).toBe(status);
    expect(await res.json()).toEqual({ error: message });
  });

  it('never leaks the raw message and handles errors without a code', async () => {
    const res = dbErrorResponse({ message: RAW });
    const text = JSON.stringify(await res.json());
    expect(res.status).toBe(500);
    expect(text).not.toContain('secret detail');
  });

  it('logs the raw error with context', () => {
    const err = { code: PG_UNIQUE_VIOLATION, message: RAW };
    dbErrorResponse(err, '[API Keys] insert failed');
    expect(mockError).toHaveBeenCalledWith('[API Keys] insert failed', err, {
      code: PG_UNIQUE_VIOLATION,
    });
  });
});
