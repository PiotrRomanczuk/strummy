import { isAllowedAvatarUrl } from '@/schemas/shared/avatar-url';
import { allowedAvatarOrigins } from './avatar-origins';
import { isAvatarUploadEnabled } from './avatar-upload-flag';

/**
 * Whether `next` may be saved as someone's picture address given what is
 * stored now. The same rule as the profile route (own storage while uploading
 * is on, any https address while it is off), except that a value the person did
 * not change always passes: an address stored under an older rule must not
 * block saving the other fields of the form.
 */
export function isAvatarChangeAllowed(next: string, stored: string | null): boolean {
  if (next === stored) return true;
  return isAllowedAvatarUrl(next, allowedAvatarOrigins(), isAvatarUploadEnabled());
}
