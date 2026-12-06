/**
 * @jest-environment node
 */
/**
 * How inFakt's error replies become typed errors. The `isRetryable` flag is
 * the money-relevant part: a retry of a refused (4xx) invoice would loop or
 * double-issue, while a 429/5xx/network failure is safe to try again later.
 */
import { invalidResponseError, mapErrorResponse, networkError } from './infakt-errors';

describe('mapErrorResponse: kind and retryability by status', () => {
  it.each([
    [401, 'unauthorized', false],
    [404, 'not_found', false],
    [422, 'validation', false],
    [400, 'http', false],
    [402, 'http', false],
    [403, 'http', false],
    [409, 'http', false],
    [429, 'http', true],
    [500, 'http', true],
    [502, 'http', true],
    [503, 'http', true],
  ])('%i -> %s (retryable: %s)', (status, kind, isRetryable) => {
    expect(mapErrorResponse(status, null)).toMatchObject({ kind, status, isRetryable });
  });

  it('gives every error a readable message even with no body', () => {
    for (const status of [401, 404, 422, 429, 500]) {
      expect(mapErrorResponse(status, null).message.length).toBeGreaterThan(5);
    }
    expect(mapErrorResponse(503, null).message).toContain('503');
  });
});

describe('mapErrorResponse: bodies', () => {
  it('prefers the top-level error string for the message', () => {
    const error = mapErrorResponse(401, { error: 'Invalid API key', errors: { x: ['y'] } });
    expect(error.message).toBe('Invalid API key');
  });

  it('falls back to the first field error', () => {
    const error = mapErrorResponse(422, {
      errors: { gross_price: ['must be greater than 0', 'x'] },
    });
    expect(error).toMatchObject({
      kind: 'validation',
      message: 'gross_price: must be greater than 0, x',
      fieldErrors: { gross_price: ['must be greater than 0', 'x'] },
    });
  });

  it('accepts a single string per field as well as an array', () => {
    expect(mapErrorResponse(422, { errors: { invalid_resource: 'nope' } }).fieldErrors).toEqual({
      invalid_resource: ['nope'],
    });
  });

  it('drops non-string messages and empty fields', () => {
    const error = mapErrorResponse(422, {
      errors: { a: [1, null, { b: 1 }], b: [], c: ['ok', 5] },
    });
    expect(error.fieldErrors).toEqual({ c: ['ok'] });
  });

  it.each([
    ['an array', [1, 2]],
    ['a string', 'Internal Server Error'],
    ['a number', 7],
    ['null', null],
    ['undefined', undefined],
  ])('reads %s as no details instead of throwing', (_name, body) => {
    expect(mapErrorResponse(500, body)).toMatchObject({ kind: 'http', fieldErrors: {} });
  });

  it('ignores an errors value that is not an object', () => {
    expect(mapErrorResponse(422, { errors: 'bad' }).fieldErrors).toEqual({});
    expect(mapErrorResponse(422, { errors: ['bad'] }).fieldErrors).toEqual({});
  });
});

describe('mapErrorResponse: the bank-account refusal', () => {
  it.each([['bank_account'], ['bank_name']])('422 on %s is a readable no_bank_account', (field) => {
    const error = mapErrorResponse(422, { errors: { [field]: ['can’t be blank'] } });
    expect(error.kind).toBe('no_bank_account');
    expect(error.message).toContain('bank account');
    expect(error.isRetryable).toBe(false);
    expect(error.fieldErrors).toEqual({ [field]: ['can’t be blank'] });
  });

  it('only a 422 is read as the bank refusal', () => {
    expect(mapErrorResponse(400, { errors: { bank_account: ['blank'] } }).kind).toBe('http');
  });
});

describe('fixed errors', () => {
  it('a network failure is retryable and has no status', () => {
    expect(networkError()).toMatchObject({ kind: 'network', status: null, isRetryable: true });
  });

  it('an unreadable reply keeps its status and is not retryable', () => {
    expect(invalidResponseError(200)).toMatchObject({
      kind: 'invalid_response',
      status: 200,
      isRetryable: false,
    });
  });
});
