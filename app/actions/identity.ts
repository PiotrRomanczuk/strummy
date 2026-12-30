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
        createdAt: i.createdAt,
        lastSignInAt: i.lastSignInAt,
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

    if (!identities.some((i) => i.id === identityId)) {
      return { error: 'Identity not found.' };
    }

    // Unlinking is the auth server's own operation and takes its own identity
    // record, so this one read stays outside the session seam.
    const supabase = await createClient();
    const { data, error: readError } = await supabase.auth.getUser();
    const identity = data.user?.identities?.find((i) => i.id === identityId);
    if (readError || !identity) {
      return { error: 'Could not read your sign-in methods. Try again.' };
    }
    const { error } = await supabase.auth.unlinkIdentity(identity);

    if (error) {
      return { error: error.message };
    }

    return { success: true };
  });
}
