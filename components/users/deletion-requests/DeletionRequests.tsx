'use client';

import { useTranslations } from 'next-intl';
import { AlertTriangle, UserX } from 'lucide-react';

import { DataList } from '@/components/shared/DataList';
import EmptyState from '@/components/shared/EmptyState';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import type { DeletionRequestList } from '@/lib/services/account-deletion.types';

import { DeletionRequestsConfirm } from './DeletionRequests.Confirm';
import { DeletionRequestsResult } from './DeletionRequests.Result';
import { DeletionRequestsRow } from './DeletionRequests.Row';
import { DELETION_REQUESTS_TEMPLATE, freshPanel } from './deletion-requests.helpers';
import { useCarryOutDeletion } from './useCarryOutDeletion';

/** Read failure, the overdue alert and the note that open requests were cut. */
const ListAlerts = ({ list }: { list: DeletionRequestList | null }) => {
  const t = useTranslations('DeletionRequests');
  return (
    <>
      {list === null && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{t('loadFailed')}</AlertDescription>
        </Alert>
      )}
      {list && list.overdueCount > 0 && (
        <Alert variant="destructive" className="mb-4" data-testid="deletion-overdue">
          <AlertTriangle aria-hidden="true" />
          <AlertTitle>{t('overdueTitle')}</AlertTitle>
          <AlertDescription>{t('overdueBody', { count: list.overdueCount })}</AlertDescription>
        </Alert>
      )}
      {list?.openTruncated && (
        <Alert className="mb-4" data-testid="deletion-open-truncated">
          <AlertDescription>{t('openTruncated')}</AlertDescription>
        </Alert>
      )}
    </>
  );
};

/**
 * Admin list of account-deletion requests (OpenProject #1882). Nothing runs
 * on its own (D1): the admin carries out a due request by hand, after typing
 * the confirmation word. `list` null = the read failed.
 */
export const DeletionRequests = ({ list }: { list: DeletionRequestList | null }) => {
  const t = useTranslations('DeletionRequests');
  const flow = useCarryOutDeletion();
  const requests = list?.requests ?? [];
  const panel = freshPanel(flow.panel, requests);
  const columns = [t('colPerson'), t('colRequested'), t('colTerm'), t('colState'), ''].map(
    (label) => ({ label })
  );

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pt-5 pb-16 text-[13px] leading-[1.4] text-[var(--ink)] md:px-8 md:pt-7">
      <div className="mb-4">
        <ListPageHeader
          eyebrow={t('eyebrow')}
          title={t('title')}
          subtitle={t('subtitle', { count: requests.length })}
        />
      </div>
      <ListAlerts list={list} />
      {panel && <DeletionRequestsResult panel={panel} onClose={flow.dismiss} />}
      <DataList
        columns={columns}
        template={DELETION_REQUESTS_TEMPLATE}
        empty={<EmptyState icon={UserX} title={t('emptyTitle')} description={t('emptyBody')} />}
      >
        {requests.map((r) => (
          <DeletionRequestsRow
            key={r.profileId}
            request={r}
            onCarryOut={flow.open}
            onReopen={flow.reopen}
          />
        ))}
      </DataList>
      {list?.doneTruncated && (
        <p className="mt-3 text-[12px] text-[var(--ink-3)]" data-testid="deletion-done-truncated">
          {t('doneTruncated')}
        </p>
      )}
      <DeletionRequestsConfirm
        key={flow.target?.profileId ?? 'closed'}
        target={flow.target}
        isPending={flow.isPending}
        error={flow.error}
        onCancel={flow.close}
        onConfirm={flow.confirm}
      />
    </div>
  );
};
