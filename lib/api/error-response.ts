/**
 * The one error response shape for API routes: `{ error: string }` plus an
 * optional `details` (field -> messages) on validation failures.
 * Raw database / upstream messages go to the logger, never to the client.
 */

import { NextResponse } from 'next/server';
import type { ZodError } from 'zod';
import { createLogger } from '@/lib/logger';
import { formatZodErrors, mapSupabaseError } from './errors';
import {
  PG_CHECK_VIOLATION,
  PG_FOREIGN_KEY_VIOLATION,
  PG_INSUFFICIENT_PRIVILEGE,
  PG_NOT_NULL_VIOLATION,
  PG_UNIQUE_VIOLATION,
  PGRST_NO_ROWS,
} from './pg-error-codes';

const log = createLogger('API');

const GENERIC_MESSAGE = 'An unexpected error occurred';

const DB_ERROR_STATUS: Record<string, number> = {
  [PG_UNIQUE_VIOLATION]: 409,
  [PG_FOREIGN_KEY_VIOLATION]: 409,
  [PG_NOT_NULL_VIOLATION]: 400,
  [PG_CHECK_VIOLATION]: 400,
  [PG_INSUFFICIENT_PRIVILEGE]: 403,
  [PGRST_NO_ROWS]: 404,
};

export interface DbErrorLike {
  code?: string;
  message?: string;
}

export function apiErrorResponse(
  message: string,
  status: number,
  details?: Record<string, string[]>
): NextResponse {
  return NextResponse.json({ error: message, ...(details && { details }) }, { status });
}

export function validationErrorResponse(error: ZodError): NextResponse {
  return apiErrorResponse('Validation failed', 400, formatZodErrors(error));
}

export function dbErrorResponse(error: DbErrorLike, context?: string): NextResponse {
  log.error(context ?? 'Database error', error, { code: error.code });

  const status = error.code ? DB_ERROR_STATUS[error.code] : undefined;
  if (!status) return apiErrorResponse(GENERIC_MESSAGE, 500);
  return apiErrorResponse(mapSupabaseError({ code: error.code }), status);
}
