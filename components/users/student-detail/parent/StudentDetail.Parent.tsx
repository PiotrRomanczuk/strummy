'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { cn } from '@/lib/utils';
import type { StudentParent } from '@/lib/services/student-parent-queries';

import { OV_LINK, OV_LINK_DANGER, OvRow } from '../overview/StudentDetail.OverviewCard';
import { ParentInviteForm } from './StudentDetail.Parent.Form';
import { useParentLink } from '../../useParentLink';

type LinkedProps = {
  linked: NonNullable<StudentParent['linked']>;
  isBusy: boolean;
  onResend: () => void;
  onUnlink: () => void;
};

const LinkedParentRows = ({ linked, isBusy, onResend, onUnlink }: LinkedProps) => {
  const t = useTranslations('Users');
  return (
    <>
      <OvRow>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2">
            <b className="font-semibold">{linked.name ?? linked.email}</b>
            <ToneBadge tone={linked.status === 'active' ? 'success' : 'gold'}>
              {t(`parentStatus.${linked.status}`)}
            </ToneBadge>
          </p>
          {linked.email && <p className="text-[13px] text-[var(--ink-3)]">{linked.email}</p>}
        </div>
      </OvRow>
      <OvRow className="gap-4">
        {linked.status !== 'active' && (
          <Button
            variant="link"
            className={cn(OV_LINK, 'h-auto p-0')}
            disabled={isBusy}
            onClick={onResend}
          >
            {t('parentResend')}
          </Button>
        )}
        <Button
          variant="link"
          className={cn(OV_LINK_DANGER, 'ml-auto h-auto p-0')}
          disabled={isBusy}
          onClick={onUnlink}
        >
          {t('parentUnlink')}
        </Button>
      </OvRow>
    </>
  );
};

type Props = { studentId: string; parent: StudentParent };

/**
 * The student's parent as rows of the family card. Nobody linked: one collapsed
 * row with "Add →" that opens the invite form (the product is for adults, so
 * this stays out of the way). Linked: name, status badge, re-send and unlink.
 */
export const StudentParentCard = ({ studentId, parent }: Props) => {
  const t = useTranslations('Users');
  const { feedback, isBusy, invite, resend, unlink } = useParentLink(studentId);
  const [isOpen, setIsOpen] = useState(false);
  const { linked } = parent;
  const isFieldError = feedback?.kind === 'error' && feedback.field !== undefined;

  return (
    <div data-testid="student-parent">
      {linked ? (
        <LinkedParentRows linked={linked} isBusy={isBusy} onResend={resend} onUnlink={unlink} />
      ) : (
        <Accordion
          type="single"
          collapsible
          value={isOpen ? 'invite' : ''}
          onValueChange={(value) => setIsOpen(value === 'invite')}
        >
          <AccordionItem value="invite" className="border-b-0">
            <OvRow>
              <div className="min-w-0 flex-1">
                <b className="font-semibold">{t('parentTitle')}</b>
                <p className="text-[13px] text-[var(--ink-3)]">{t('parentRowHint')}</p>
              </div>
              <AccordionTrigger className={cn(OV_LINK, 'flex-none items-center gap-1 py-0')}>
                {isOpen ? t('cancelButton') : t('parentAdd')}
              </AccordionTrigger>
            </OvRow>
            <AccordionContent className="pb-0">
              <ParentInviteForm
                id="parent-invite-form"
                parent={parent}
                isBusy={isBusy}
                feedback={feedback}
                onSubmit={invite}
              />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
      {feedback && !isFieldError && (
        <p
          role={feedback.kind === 'error' ? 'alert' : 'status'}
          className={`px-[18px] pb-3 text-[13px] ${feedback.kind === 'error' ? 'text-[var(--danger)]' : 'text-[var(--ink-3)]'}`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
};
