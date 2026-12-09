import { productionErrorCode, type ProductionErrorCode } from '@/lib/content/production-errors';

/** A failed Production tab request, carrying the code the view translates. */
export class ProductionApiError extends Error {
  readonly code: ProductionErrorCode;

  constructor(code: ProductionErrorCode) {
    super(code);
    this.name = 'ProductionApiError';
    this.code = code;
  }
}

/** Throw the response's error code; a body that is not JSON counts as a server error. */
export async function throwProductionError(res: Response): Promise<never> {
  const body: unknown = await res.json().catch(() => null);
  throw new ProductionApiError(productionErrorCode(res.status, body));
}

/** Key under `Songs.productionErrors` for any error a hook catches (network errors included). */
export const productionErrorKey = (error: unknown): ProductionErrorCode =>
  error instanceof ProductionApiError ? error.code : 'serverError';
