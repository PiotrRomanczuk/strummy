'use client';

import { useTranslations } from 'next-intl';
import { Play } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthDivider } from '@/components/auth/AuthLayout';

interface SignInDemoProps {
  isDisabled: boolean;
  onStart: () => void;
}

/** "— LUB —" and the demo-studio button under the credentials form. */
export function SignInDemo({ isDisabled, onStart }: SignInDemoProps) {
  const t = useTranslations('Auth');
  return (
    <>
      <AuthDivider />
      <Button
        type="button"
        variant="secondary"
        size="lg"
        disabled={isDisabled}
        onClick={onStart}
        data-testid="signin-demo"
      >
        <Play className="h-4 w-4" aria-hidden="true" /> {t('tryDemo')}
      </Button>
    </>
  );
}
