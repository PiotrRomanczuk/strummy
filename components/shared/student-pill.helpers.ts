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
  const others = all.filter((o) => o.id !== student.id).map(words);
  const first = parts[0];
  if (!others.some((o) => o[0] === first)) return first;
  const initial = parts.length > 1 ? `${first} ${parts[parts.length - 1][0]}.` : first;
  const clashes = others.some(
    (o) => o[0] === first && o.length > 1 && o[o.length - 1][0] === parts[parts.length - 1][0]
  );
  return parts.length > 1 && !clashes ? initial : parts.join(' ');
}
