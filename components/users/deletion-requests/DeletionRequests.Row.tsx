'use client';

import { useFormatter, useTranslations } from 'next-intl';

import {
  DataListActionCell,
  DataListCell,
  DataListRow,
  DataListTitle,
} from '@/components/shared/DataList';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Button } from '@/components/ui/button';
import type {
  DeletionOutcome,
  DeletionRequest,
  DeletionRequestState,
} from '@/lib/services/account-deletion.types';
import type { StatusTone } from '@/lib/utils/status-dictionary';

import { DELETION_REQUESTS_TEMPLATE, canCarryOut } from './deletion-requests.helpers';

const TONE: Record<DeletionRequestState, StatusTone> = {
  waiting: 'neutral',
  due: 'danger',
  manual: 'gold',
  done: 'ok',
};

const StateCell = ({ request }: { request: DeletionRequest }) => {
  const t = useTranslations('DeletionRequests');
  return (
    <span className="grid justify-items-start gap-1">
      <StatusBadge
        status={request.state}
        tone={TONE[request.state]}
        labelMap={{ [request.state]: t(`state.${request.state}`) }}
      />
      {request.manualReason && (
        <span className="whitespace-normal text-[12px] text-[var(--ink-3)]">
          {t(`manual.${request.manualReason}`)}
        </span>
      )}
    </span>
  );
};

const RequestTitle = ({ request: r }: { request: DeletionRequest }) => (
  <DataListTitle>
    <span className="block truncate not-italic text-[13.5px] font-medium">{r.name ?? r.email}</span>
    {r.name && r.email && (
      <span className="block truncate font-mono text-[11px] not-italic text-[var(--ink-4)]">
        {r.email}
      </span>
    )}
  </DataListTitle>
);

type Props = {
  request: DeletionRequest;
  onCarryOut: (request: DeletionRequest) => void;
  onReopen: (outcome: DeletionOutcome) => void;
};

const RequestAction = ({ request, dueDate, onCarryOut, onReopen }: Props & { dueDate: string }) => {
  const t = useTranslations('DeletionRequests');
  const { outcome } = request;
  if (request.state === 'done' && outcome) {
    return (
      <Button variant="outline" size="sm" onClick={() => onReopen(outcome)}>
        {t('openRecord')}
      </Button>
    );
  }
  if (canCarryOut(request)) {
    return (
      <Button variant="destructive-outline" size="sm" onClick={() => onCarryOut(request)}>
        {t('carryOut')}
      </Button>
    );
  }
  if (request.state !== 'waiting') return null;
  return (
    <span className="text-[12px] text-[var(--ink-3)]">{t('availableFrom', { date: dueDate })}</span>
  );
};

/** One request: who, when, the term, the state, and the button only when it may run. */
export const DeletionRequestsRow = ({ request: r, onCarryOut, onReopen }: Props) => {
  const t = useTranslations('DeletionRequests');
  const format = useFormatter();
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });
  const term =
    r.state === 'done'
      ? '—'
      : r.daysLeft > 0
        ? t('termLeft', { days: r.daysLeft })
        : t('termPast', { days: -r.daysLeft });

  return (
    <DataListRow
      template={DELETION_REQUESTS_TEMPLATE}
      testId={`deletion-request-${r.profileId}`}
      mobileSplit
      mobileMeta={
        <span className="grid gap-1">
          <StateCell request={r} />
          <span>
            {date(r.requestedAt)} · {term}
          </span>
        </span>
      }
    >
      <RequestTitle request={r} />
      <DataListCell mono>{date(r.requestedAt)}</DataListCell>
      <DataListCell>{term}</DataListCell>
      <DataListCell>
        <StateCell request={r} />
      </DataListCell>
      <DataListActionCell>
        <RequestAction
          request={r}
          dueDate={date(r.dueAt)}
          onCarryOut={onCarryOut}
          onReopen={onReopen}
        />
      </DataListActionCell>
    </DataListRow>
  );
};
