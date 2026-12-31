'use server';

import { unlinkSessionIdentity } from '@/lib/auth/session';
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

    const { error } = await unlinkSessionIdentity(identityId);

    if (error === 'not-found') {
      return { error: 'Could not read your sign-in methods. Try again.' };
    }
    if (error) {
      return { error: error.message };
    }

    return { success: true };
  });
}
