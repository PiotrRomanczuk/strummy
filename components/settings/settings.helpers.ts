/** Roles a profile can show on its Role row, in display order. */
export const SETTINGS_ROLES = ['teacher', 'admin', 'student', 'parent'] as const;
export type SettingsRole = (typeof SETTINGS_ROLES)[number];

/** Roles of a signed-in user in display order (the first one is highlighted). */
export function rolesOf(flags: Record<SettingsRole, boolean>): SettingsRole[] {
  return SETTINGS_ROLES.filter((role) => flags[role]);
}

/** Up to two capital letters for the avatar placeholder: "Piotr Romańczuk" -> "PR". */
export function initialsOf(name: string): string {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0]?.toUpperCase() ?? '');
  return letters.join('') || '?';
}
