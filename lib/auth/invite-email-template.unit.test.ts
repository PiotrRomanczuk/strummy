/**
 * @jest-environment node
 *
 * One mail for every invitation (public/email/invite.html); the auth server
 * fills it in. A teacher and a student read different sentences, chosen by the
 * metadata of the invite (invite-metadata.ts).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const template = readFileSync(join(__dirname, '..', '..', 'public/email/invite.html'), 'utf8');

type Metadata = { inviter_name?: string; invited_as_teacher?: true };

/** The subset of Go templates the mail uses: flat if / else if / else on `.Data`, and values. */
const render = (metadata: Metadata) =>
  template
    .replace(/\{\{ if ([\s\S]*?)\{\{ end \}\}/g, (_all, block: string) => {
      const [conditional, otherwise] = block.split('{{ else }}');
      for (const branch of conditional.split('{{ else if ')) {
        const [, field, text] = branch.match(/^\.Data\.(\w+) \}\}([\s\S]*)$/)!;
        if (metadata[field as keyof Metadata]) return text;
      }
      return otherwise;
    })
    .replaceAll('{{ .Data.inviter_name }}', metadata.inviter_name ?? '')
    .replace(/\s+/g, ' ');

describe('invitation e-mail template', () => {
  it('tells a teacher what the app does for a teacher', () => {
    const mail = render({ inviter_name: 'Piotr Nowak', invited_as_teacher: true });
    expect(mail).toContain(
      'Piotr Nowak zaprasza Cię do Strummy — aplikacji dla nauczycieli gitary'
    );
    expect(mail).toContain('Piotr Nowak has invited you to Strummy, an app for guitar teachers');
    expect(mail).not.toContain('rodzicem');
    expect(mail).not.toContain('parent)');
  });

  it('does not say "your teacher" to a teacher when the inviter has no name', () => {
    const mail = render({ invited_as_teacher: true });
    expect(mail).toContain('Zapraszamy Cię do Strummy — aplikacji dla nauczycieli gitary');
    expect(mail).toContain('You are invited to Strummy, an app for guitar teachers');
    expect(mail).not.toContain('Twój nauczyciel');
  });

  it('keeps the text for a student or a parent', () => {
    const named = render({ inviter_name: 'Piotr Nowak' });
    expect(named).toContain('Piotr Nowak zaprasza Cię do Strummy — aplikacji, w której zobaczysz');
    expect(named).toContain('Piotr Nowak has invited you to Strummy, where you will see');
    const nameless = render({});
    expect(nameless).toContain('Twój nauczyciel gitary zaprasza Cię do Strummy');
    expect(nameless).toContain('Your guitar teacher has invited you to Strummy');
    for (const mail of [named, nameless]) expect(mail).not.toContain('nauczycieli gitary');
  });

  // The template runs on a map that may lack the key; comparing a missing
  // value (`eq`) can fail there, and then no invitation goes out at all.
  it('only asks whether a field is present', () => {
    expect(template.match(/\{\{ (else )?if (?!\.Data\.\w+ \}\})/g)).toBeNull();
    expect(render({})).not.toMatch(/\{\{ (if|else|end)/);
  });
});
