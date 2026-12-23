import type { User } from '@supabase/supabase-js';
import { useTranslations } from 'next-intl';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';

import { AccountMethods } from './AuthAccount.Methods';
import { AccountServerFields } from './AuthAccount.ServerFields';
import { AccountSummary } from './AuthAccount.Summary';
import { AccountTimeline } from './AuthAccount.Timeline';

type Props = { account: User; profileId: string; json: string; now: Date };

/** Read-only view of one sign-in account: everything the auth server returns. */
export const AuthAccount = ({ account, profileId, json, now }: Props) => {
  const t = useTranslations('AuthAccount');
  return (
    <div className="flex flex-col gap-4 md:gap-5" data-testid="auth-account">
      <AccountSummary account={account} now={now} />
      <div className="grid gap-4 md:gap-5 lg:grid-cols-2">
        <AccountTimeline account={account} />
        <AccountMethods account={account} profileId={profileId} />
      </div>
      <AccountServerFields account={account} />
      <Accordion
        type="single"
        collapsible
        className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] px-4 md:px-5"
      >
        <AccordionItem value="raw">
          <AccordionTrigger>{t('sectionRaw')}</AccordionTrigger>
          <AccordionContent>
            <pre className="m-0 overflow-x-auto rounded-lg bg-[var(--paper)] p-4 font-mono text-xs">
              {json}
            </pre>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
};
