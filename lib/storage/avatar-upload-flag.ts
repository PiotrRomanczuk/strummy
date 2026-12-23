/**
 * Whether profile pictures can be uploaded to the app's own storage.
 *
 * Variable: `NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED` — the literal `false` switches
 * uploading off (some deployments have no file storage); anything else, or
 * unset, leaves it on. It is public on purpose: the settings form hides the
 * upload button with it, and the two writers of `profiles.avatar_url` (the
 * profile route and the settings action) pick the address rule with it, so the
 * form and the server always agree. Read it only through this function.
 */
export function isAvatarUploadEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AVATAR_UPLOAD_ENABLED !== 'false';
}
