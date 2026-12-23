/**
 * What an admin may not do to their own profile through PUT: either change
 * would lock them out, and the only admin has nobody to undo it.
 * Returns the refusal text, or null when the update may go on.
 */
export function ownProfileRefusal(body: { isActive?: boolean; isAdmin?: boolean }): string | null {
  if (body.isActive === false) return 'You cannot deactivate your own account';
  if (body.isAdmin === false) return 'You cannot remove your own admin role';
  return null;
}
