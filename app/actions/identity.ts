'use server';

import { createClient } from '@/lib/supabase/server';
import { runAction } from '@/lib/auth/action-auth';

export async function listIdentities() {
  return runAction({ name: 'listIdentities' }, async ({ user }) => {
    const identities = user.identities ?? [];

    return {
      success: true,
      identities: identities.map((i) => ({
        id: i.id,
        provider: i.provider,
        createdAt: i.created_at,
        lastSignInAt: i.last_sign_in_at,
      })),
    };
  });
}

export async function unlinkIdentity(identityId: string) {
  return runAction({ name: 'unlinkIdentity', write: true }, async ({ user }) => {
    const identities = user.identities ?? [];

    if (identities.length <= 1) {
      return { error: 'Cannot remove your only sign-in method. Add another method first.' };
    }

    const identity = identities.find((i) => i.id === identityId);
    if (!identity) {
      return { error: 'Identity not found.' };
    }

    const supabase = await createClient();
    const { error } = await supabase.auth.unlinkIdentity(identity);

    if (error) {
      return { error: error.message };
    }

    return { success: true };
  });
}
