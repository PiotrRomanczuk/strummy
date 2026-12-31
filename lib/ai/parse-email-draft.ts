/**
 * The e-mail agent answers with a "Subject: …" line and then the body (`lib/ai/agents/communication.ts`).
 * Pure, so the streaming screen and the server action read a draft the same way.
 */

export interface EmailDraft {
  /** Empty when the reply has no subject line. */
  subject: string;
  body: string;
}

/** A subject line, also in bold or with the Polish word a model may use instead. */
const SUBJECT_LINE = /^[ \t]*\**(?:Subject|Temat)[ \t]*:\**[ \t]*(.*?)\**[ \t]*$/im;

export function parseEmailDraft(content: string): EmailDraft {
  const match = content.match(SUBJECT_LINE);
  if (!match) return { subject: '', body: content.trim() };
  return { subject: match[1].trim(), body: content.replace(SUBJECT_LINE, '').trim() };
}
