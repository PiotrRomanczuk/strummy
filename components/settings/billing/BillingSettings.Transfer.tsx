import { useTranslations } from 'next-intl';

import { Textarea } from '@/components/ui/textarea';
import { TRANSFER_INSTRUCTIONS_MAX } from '@/schemas/BillingSchema';

import { BillingSettingsRow } from './BillingSettings.Row';

/** The account details a family sees next to an unpaid package. */
export const BillingSettingsTransfer = ({ instructions }: { instructions: string | null }) => {
  const t = useTranslations('Billing');
  return (
    <BillingSettingsRow id="billing-transfer" label={t('transferLabel')}>
      <Textarea
        id="billing-transfer"
        name="transferInstructions"
        maxLength={TRANSFER_INSTRUCTIONS_MAX}
        defaultValue={instructions ?? ''}
        aria-describedby="billing-transfer-hint"
      />
      <p id="billing-transfer-hint" className="m-0 max-w-prose text-[12.5px] text-muted-foreground">
        {t('transferHint')}
      </p>
    </BillingSettingsRow>
  );
};
