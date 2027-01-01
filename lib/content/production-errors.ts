/**
 * Error codes of the Production tab endpoints (song videos, content posts and
 * their metrics, hashtag sets). A failed call answers `{ error, code }`: the
 * `error` text is fixed English for logs and API clients, the `code` is what
 * the hooks translate. Plain module: the client hooks import it too.
 */
export const PRODUCTION_ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'demoAccount',
  'invalidInput',
  'notFound',
  'conflict',
  'invalidTransition',
  'serverError',
] as const;
export type ProductionErrorCode = (typeof PRODUCTION_ERROR_CODES)[number];

export type ProductionError = { error: string; code: ProductionErrorCode; status: number };

const DETAILS: Record<ProductionErrorCode, { status: number; error: string }> = {
  unauthorized: { status: 401, error: 'Unauthorized' },
  forbidden: { status: 403, error: 'Forbidden' },
  demoAccount: { status: 403, error: 'This action is not available on test accounts' },
  invalidInput: { status: 400, error: 'Invalid request data' },
  notFound: { status: 404, error: 'Not found' },
  conflict: { status: 409, error: 'Already exists' },
  invalidTransition: { status: 422, error: 'Invalid status change' },
  serverError: { status: 500, error: 'Internal server error' },
};

export function productionError(code: ProductionErrorCode): ProductionError {
  return { code, ...DETAILS[code] };
}

const isCode = (value: unknown): value is ProductionErrorCode =>
  PRODUCTION_ERROR_CODES.includes(value as ProductionErrorCode);

/**
 * The code of a failed response body. Answers of the shared auth gate carry no
 * code, so their status stands in for it.
 */
export function productionErrorCode(status: number, body: unknown): ProductionErrorCode {
  const code = (body as { code?: unknown } | null)?.code;
  if (isCode(code)) return code;
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  return 'serverError';
}
