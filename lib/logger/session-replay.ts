/** Names under which the auth server hands a session over in an address fragment. */
const SESSION_PARAMS = ['access_token', 'refresh_token'];

/**
 * May this page load be recorded by Sentry Session Replay?
 *
 * The links in the reset and invitation mails carry the session after the `#`,
 * and a recording keeps the full address of the page. The rest of the SDK (errors,
 * breadcrumbs, spans) filters such values itself; a recording is not filtered, and
 * `beforeAddRecordingEvent` does not see the event that holds the address. So a page
 * opened from such a link is not recorded at all. Every one is a full page load,
 * hence one look when Sentry starts is enough.
 */
export function canRecordSession(hash: string): boolean {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  return !SESSION_PARAMS.some((name) => params.has(name));
}
