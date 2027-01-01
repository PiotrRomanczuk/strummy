/**
 * Names, titles and notes in a mail come from people and are shown as they were
 * written, whatever characters they hold.
 */

const ENTITIES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Text for the HTML of a mail. The building blocks do this for the text they are given. */
export function escapeHtml(value: string | number): string {
  return String(value).replace(/[&<>"']/g, (char) => ENTITIES[char]);
}

const LINK_SCHEMES = new Set(['https:', 'http:', 'mailto:']);

/** The address a button leads to, or null for anything but a web or mail address. */
export function linkAddress(url: string): string | null {
  try {
    const { protocol, href } = new URL(url);
    return LINK_SCHEMES.has(protocol) ? href : null;
  } catch {
    return null;
  }
}

/** A subject is one line. */
export function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}
