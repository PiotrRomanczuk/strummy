/**
 * Route handlers for the RLS suites: build the request an API client sends
 * and give a fixture user a real API key, so a test can call `GET`/`POST` of
 * an `app/api/**` route as that user against the dev stack.
 *
 * Two ways in, the same two `withApiAuth` accepts:
 *  - cookie session: `actAs(user)` first, then a request without `bearer`;
 *  - API key: `seedApiKey(...)` and a request with `bearer: key`. The key is a
 *    real `api_keys` row (only its hash is stored), so `validateApiKey`
 *    resolves its owner exactly as it does in production.
 *
 * Nothing is faked: the handler runs its own Supabase clients against the
 * stack `readRlsEnv` resolved (and checked against production).
 */
import crypto from 'node:crypto';

import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';

import { hashApiKey } from '@/lib/api-keys';

const ORIGIN = 'http://localhost:3000';

export type ApiCall = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** A `gcrm_…` API key or an access token; omitted = cookie session (or none). */
  bearer?: string;
  /** JSON body; sent as-is. */
  body?: unknown;
};

/** The request a client sends to `path` (path + query string, e.g. `/api/lessons?userId=x`). */
export function apiRequest(path: string, call: ApiCall = {}): NextRequest {
  const headers = new Headers();
  if (call.bearer) headers.set('Authorization', `Bearer ${call.bearer}`);
  if (call.body !== undefined) headers.set('Content-Type', 'application/json');
  return new NextRequest(new URL(path, ORIGIN), {
    method: call.method ?? (call.body === undefined ? 'GET' : 'POST'),
    headers,
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
  });
}

export type SeededApiKey = { id: string; key: string };

/**
 * An active API key owned by `ownerAuthId` (auth.users.id — `api_keys.user_id`
 * is an auth id, like the key manager writes it). The row also goes with its
 * owner's auth user; delete it yourself with {@link deleteApiKeys} anyway.
 */
export async function seedApiKey(
  service: SupabaseClient,
  ownerAuthId: string,
  label: string
): Promise<SeededApiKey> {
  const key = `gcrm_${crypto.randomBytes(24).toString('hex')}`;
  const { data, error } = await service
    .from('api_keys')
    .insert({
      user_id: ownerAuthId,
      name: `RLS ${label} key`,
      key_hash: hashApiKey(key),
      is_active: true,
    })
    .select('id')
    .single();
  if (error || !data) throw new Error(`seed api key failed: ${error?.message ?? 'no row'}`);
  return { id: (data as { id: string }).id, key };
}

/** Delete the API keys a suite seeded; throws if the delete fails. */
export async function deleteApiKeys(service: SupabaseClient, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const { error } = await service.from('api_keys').delete().in('id', ids);
  if (error) throw new Error(`api key cleanup failed: ${error.message}`);
}

/** Status and parsed JSON body of a route handler's response (`T` is the caller's claim). */
export async function readResponse<T = Record<string, unknown>>(
  response: Response
): Promise<{ status: number; json: T }> {
  const text = await response.text();
  const json = (text ? JSON.parse(text) : {}) as T;
  return { status: response.status, json };
}
