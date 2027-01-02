/**
 * `strummy.online/pokaz`: the address the owner says on the phone and types into
 * an SMS. It marks the request as coming from a call and forces Polish, also on a
 * phone set to English. Not in the sitemap: nobody finds it by searching.
 */
const TARGET = '/for-teachers?source=telefon&lang=pl';

export function GET(): Response {
  // A relative `Location` keeps whatever host and scheme the visitor used.
  return new Response(null, { status: 307, headers: { Location: TARGET } });
}
