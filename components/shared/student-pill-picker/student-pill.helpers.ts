type Named = { id: string; name?: string | null; email?: string | null };

const words = (s: Named): string[] => s.name?.trim().split(/\s+/).filter(Boolean) ?? [];

/**
 * The shortest label that tells this student apart from the others in the
 * same picker (#3745): the first name; first name + surname initial when two
 * students share it; the full name when even that collides. No name → e-mail.
 */
export function pillLabel(student: Named, all: readonly Named[]): string {
  const parts = words(student);
  if (parts.length === 0) return student.email || '?';
  // Compared without case: "emma" and "Emma" look the same on a chip.
  const key = (word: string | undefined) => word?.toLocaleLowerCase('pl');
  const others = all.filter((o) => o.id !== student.id).map(words);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!others.some((o) => key(o[0]) === key(first))) return first;
  const clashes = others.some(
    (o) => key(o[0]) === key(first) && o.length > 1 && key(o[o.length - 1][0]) === key(last[0])
  );
  return parts.length > 1 && !clashes ? `${first} ${last[0]}.` : parts.join(' ');
}
