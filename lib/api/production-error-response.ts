import { NextResponse } from 'next/server';

import {
  productionError,
  type ProductionError,
  type ProductionErrorCode,
} from '@/lib/content/production-errors';
import { createLogger } from '@/lib/logger';

const log = createLogger('production-api');

/** Postgres unique violation: the row (name, or song + platform + time) already exists. */
const UNIQUE_VIOLATION = '23505';
/** PostgREST `.single()` found no row (missing, or hidden by RLS). */
const NO_ROW = 'PGRST116';
/** Foreign key violation: the song or post the row points at does not exist. */
const MISSING_PARENT = '23503';

/** A database error as a code. Its message goes to the log, never into the response. */
export function databaseError(error: { code?: string; message?: string }): ProductionError {
  if (error.code === UNIQUE_VIOLATION) return productionError('conflict');
  if (error.code === NO_ROW || error.code === MISSING_PARENT) return productionError('notFound');
  log.error('Database error', { code: error.code, message: error.message });
  return productionError('serverError');
}

/** `{ error, code }` with the code's status, for the Production tab endpoints. */
export function productionErrorResponse(
  failure: ProductionError | ProductionErrorCode
): NextResponse {
  const { error, code, status } = typeof failure === 'string' ? productionError(failure) : failure;
  return NextResponse.json({ error, code }, { status });
}
