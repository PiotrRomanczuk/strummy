/**
 * RLS acceptance tests for `current_user_has_credential()`: a SECURITY DEFINER helper that reads auth.users and
 * auth.identities, so it must answer only about the caller and never for an anonymous visitor.
 *
 * Not covered: an invited student who never chose a password. Its comment promises `false`, but GoTrue writes
 * encrypted_password when the invite link is verified (see 20261215180000_profiles_signed_in_password_pending.sql),
 * so today it answers `true`. Nothing calls the function; the fix is tracked separately.
 */

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import {
  createServiceClient,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  type SeededUser,
} from './index';

const anonClient = (): SupabaseClient => {
  const env = readRlsEnv();
  if (!env) throw new Error('RLS test env not available');
  return createClient(env.supabaseUrl, env.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

describeIfRls('current_user_has_credential — signed-in callers only', () => {
  const service = createServiceClient();
  let withPassword: SeededUser;

  beforeAll(async () => {
    withPassword = await createSignedInRlsUser(service, 'student', 'credential-pw');
  }, 30_000);

  afterAll(async () => {
    if (withPassword) await service.auth.admin.deleteUser(withPassword.userId);
  });

  it('an anonymous visitor cannot call it', async () => {
    const result = await anonClient().rpc('current_user_has_credential');
    expect(result.error).not.toBeNull();
  });

  it('is true for an account with a password', async () => {
    const result = await withPassword.client.rpc('current_user_has_credential');
    expect(result.error).toBeNull();
    expect(result.data).toBe(true);
  });
});
