import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DataListActionCell, DataListCell } from '@/components/shared/DataList';
import { Button } from '@/components/ui/button';

import { InlineInviteButton } from '../InlineInviteButton';

type Props = {
  userId: string;
  /** Address to (re)invite at, or null when no invite is due. */
  inviteTo: string | null;
  isShadow: boolean;
  isAdmin: boolean;
};

/**
 * The row's last cell: invite / resend, admin "Edytuj →", or a chevron. On a
 * phone (design v2 1d) the labels shorten to "Zaproś" / "Ponów" / "Edytuj".
 */
export const UsersListRowAction = ({ userId, inviteTo, isShadow, isAdmin }: Props) => {
  const t = useTranslations('Users');
  if (!inviteTo && !isAdmin) {
    return (
      <DataListCell align="right">
        <ChevronRight aria-hidden="true" className="ml-auto size-4 text-[var(--ink-4)]" />
      </DataListCell>
    );
  }
  return (
    <DataListActionCell>
      {inviteTo ? (
        <InlineInviteButton
          userId={userId}
          inviteEmail={inviteTo}
          isResend={!isShadow}
          isShortOnPhone
        />
      ) : (
        <Button
          variant="link"
          size="sm"
          asChild
          className="max-[860px]:px-2 max-[860px]:text-[13px] max-[860px]:font-semibold"
        >
          <Link href={`/dashboard/users/${userId}/edit`}>
            <span className="min-[861px]:hidden">{t('listEditShort')}</span>
            <span className="max-[860px]:hidden">{t('listEditLink')}</span>
          </Link>
        </Button>
      )}
    </DataListActionCell>
  );
};
