import { NextRequest, NextResponse } from 'next/server';
import { isAppLocale } from '@/i18n/locales';
import { createAdminClient } from '@/lib/supabase/admin';
import { NotificationType, NOTIFICATION_TYPE_INFO } from '@/types/notifications';
import { verifyUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';
import { logger } from '@/lib/logger';

/**
 * /api/notifications/unsubscribe?token=…&lang=…
 *
 * GET is where a link in an e-mail lands. It changes nothing and leads to the
 * confirmation page: mail scanners open links too, and they must not unsubscribe
 * anyone. POST makes the change: from the button on that page, or from the mail
 * app's own unsubscribe button (RFC 8058, see unsubscribeHeaders()).
 *
 * The signed HMAC token from generateUnsubscribeToken() names the recipient and
 * the notification type, instead of raw userId + type params, to prevent IDOR
 * attacks. It is the only permission, never the session: the link is opened from
 * a mail app, mostly signed out, or where someone else is signed in.
 *
 * Backward-compat: if legacy userId+type params are present without a
 * token, returns 400 with a migration message instead of silently accepting.
 */

type Link = { token: string; userId: string; type: string };

/** What the signed token of the request says, or the refusal to answer with. */
function readLink(request: NextRequest): Link | { refusal: NextResponse } {
  const searchParams = request.nextUrl.searchParams;
  const token = searchParams.get('token');

  // Detect legacy (unsigned) link usage and reject with a helpful message
  if (!token && (searchParams.get('userId') || searchParams.get('type'))) {
    return {
      refusal: NextResponse.json(
        {
          error: 'legacy_params',
          message:
            'This unsubscribe link is outdated. Please use the link from a recent email, ' +
            'or manage your notification preferences in your account settings.',
        },
        { status: 400 }
      ),
    };
  }

  if (!token) {
    return {
      refusal: NextResponse.json(
        { error: 'missing_token', message: 'Unsubscribe token is required.' },
        { status: 400 }
      ),
    };
  }

  const verified = verifyUnsubscribeToken(token);
  if (!verified) {
    return {
      refusal: NextResponse.json(
        {
          error: 'invalid_token',
          message:
            'This unsubscribe link is invalid or has expired (links expire after two years).',
        },
        { status: 401 }
      ),
    };
  }

  return { token, ...verified };
}

/** Switches one type off for one person. Returns the error code for the page, or null. */
async function switchOff(userId: string, type: NotificationType) {
  if (!NOTIFICATION_TYPE_INFO[type]) return 'invalid_type';

  // Admin client: the token was checked above, and without a session RLS hides
  // the recipient's profile and preferences. Only the rows it names are touched.
  const supabase = createAdminClient();

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', userId)
    .single();
  if (profileError || !profile) {
    logger.error('User not found for unsubscribe:', profileError);
    return 'user_not_found';
  }

  // Upsert, not update: a type without a row counts as enabled, so updating
  // nothing would report success and keep the mails coming.
  const { error } = await supabase
    .from('notification_preferences')
    .upsert(
      { profile_id: userId, notification_type: type, enabled: false },
      { onConflict: 'profile_id,notification_type' }
    );
  if (error) {
    logger.error('Error updating notification preference:', error);
    return 'update_failed';
  }
  return null;
}

/** The page that asks for the change or reports it, in the language of the mail. */
function pageUrl(request: NextRequest, params: Record<string, string>): URL {
  const url = new URL('/unsubscribe', request.url);
  const lang = request.nextUrl.searchParams.get('lang');
  url.search = new URLSearchParams(isAppLocale(lang) ? { ...params, lang } : params).toString();
  return url;
}

export async function GET(request: NextRequest) {
  const link = readLink(request);
  if ('refusal' in link) return link.refusal;
  return NextResponse.redirect(pageUrl(request, { token: link.token }));
}

export async function POST(request: NextRequest) {
  const link = readLink(request);
  if ('refusal' in link) return link.refusal;

  let error: string | null;
  try {
    error = await switchOff(link.userId, link.type as NotificationType);
  } catch (cause) {
    logger.error('Unsubscribe error:', cause);
    error = 'server_error';
  }

  // RFC 8058: the mail app posts this and must get an answer, not a redirect.
  const form = await request.formData().catch(() => null);
  if (form?.get('List-Unsubscribe') === 'One-Click') {
    return error
      ? NextResponse.json({ error }, { status: 500 })
      : NextResponse.json({ unsubscribed: link.type });
  }

  // 303: the browser opens the result with a GET instead of posting to it again.
  return NextResponse.redirect(
    pageUrl(request, error ? { error } : { success: 'true', type: link.type }),
    303
  );
}
