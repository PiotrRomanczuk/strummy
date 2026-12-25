import type { CaptureResult } from 'posthog-js';

type Values = Record<string, unknown> | undefined;

/** The part of an address after `#` is for the page itself, not for statistics. */
const withoutFragment = (value: unknown) =>
  typeof value === 'string' && /^https?:\/\//.test(value) ? value.split('#', 1)[0] : value;

const clean = <T extends Values>(values: T): T =>
  values &&
  (Object.fromEntries(
    Object.entries(values).map(([name, value]) => [name, withoutFragment(value)])
  ) as T);

/**
 * PostHog `before_send`: a last look at every event, whatever added the address to
 * it. `disable_capture_url_hashes` already keeps the library itself from doing so.
 */
export function dropAddressFragments(event: CaptureResult | null): CaptureResult | null {
  if (!event) return null;
  return {
    ...event,
    properties: clean(event.properties),
    $set: clean(event.$set),
    $set_once: clean(event.$set_once),
  };
}
