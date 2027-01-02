/**
 * @jest-environment node
 *
 * The recovery mail is also what a re-sent invite becomes for a student who
 * opened the first link but never set a password (invite-delivery.ts →
 * resetPasswordForEmail). It has to read as "set your password" in Polish,
 * not as an English password reset.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..');
const template = readFileSync(join(root, 'public/email/recovery.html'), 'utf8');
const subjects = ['supabase/config.toml', 'scripts/test-stack/stack/supabase/config.toml'].map(
  (file) => {
    const config = readFileSync(join(root, file), 'utf8');
    return config.match(/\[auth\.email\.template\.recovery\]\s*\nsubject = "([^"]+)"/)?.[1];
  }
);

describe('recovery e-mail template', () => {
  it('is Polish-first and asks to set a password', () => {
    expect(template).toContain('<html lang="pl">');
    expect(template).toContain('Ustaw hasło &rarr;');
    expect(template).toMatch(/zaproszenie\s+do\s+Strummy/);
    // A teacher gets this mail too.
    expect(template).not.toMatch(/od\s+nauczyciela|your\s+teacher/);
    expect(template).not.toMatch(/prosiłeś|dostałeś|ustawiłeś/);
  });

  it('keeps a short English line and the link, and offers no code nobody can enter', () => {
    expect(template).toContain('<strong>In English:</strong>');
    expect(template.match(/\{\{ \.ConfirmationURL \}\}/g)).toHaveLength(3);
    expect(template).not.toContain('{{ .Token }}');
  });

  it('has the same Polish subject in every stack config', () => {
    expect(subjects).toEqual(['Ustaw hasło do Strummy', 'Ustaw hasło do Strummy']);
  });
});
