'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { AuthNotice } from '@/components/auth/AuthNotice';

/**
 * Shown instead of the password fields when the recovery link cannot produce a
 * session (expired, already used, or opened without one). Replaces the form
 * rather than annotating it: a form that cannot succeed should not be fillable,
 * and the user needs the next action, not just a diagnosis (design 2c).
 */
export function ResetPasswordLinkError({ message }: { message: string }) {
  const t = useTranslations('Auth');
  return (
    <div data-testid="reset-link-error">
      <AuthNotice tone="error" title={t('resetLinkDeadTitle')} message={message} />
      <Button asChild size="lg" className="mt-6 w-full">
        <Link href="/forgot-password">{t('requestNewLink')}</Link>
      </Button>
    </div>
  );
}
