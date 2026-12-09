import { useTranslations } from 'next-intl';

import { PublicHeader } from '@/components/shared/PublicHeader';

/** The shared public header, with the wording and test ids of this page. */
export const FretboardPublicHeader = ({
  isSignedIn,
  showLanguage = true,
}: {
  isSignedIn: boolean;
  showLanguage?: boolean;
}) => {
  const t = useTranslations('FretboardPublic.nav');

  return (
    <PublicHeader
      isSignedIn={isSignedIn}
      showLanguage={showLanguage}
      tone="primary"
      testIdPrefix="fbp"
      labels={{ signIn: t('signIn'), demo: t('demo'), studio: t('studio') }}
    />
  );
};
