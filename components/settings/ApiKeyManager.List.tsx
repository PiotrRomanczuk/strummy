'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import {
  DataList,
  DataListCell,
  DataListRow,
  DataListTitle,
  type DataListColumn,
} from '@/components/shared/DataList';
import EmptyState from '@/components/shared/EmptyState';
import { resolveSortLink } from '@/components/shared/list-href.helpers';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { SettingsCard } from './Settings.Card';
import { sortApiKeys, SORT_KEYS, type ApiKeySortKey } from './api-key-list.helpers';
import type { ApiKey } from './api-key-manager.types';

interface Props {
  apiKeys: ApiKey[];
  isLoading: boolean;
  onDelete: (key: ApiKey) => void;
  formatDate: (dateString: string | null) => string;
}

const TEMPLATE = 'minmax(0,1fr) 130px 130px 110px 90px';

const COLUMN_LABEL: Record<ApiKeySortKey, string> = {
  name: 'apiKeysColName',
  created_at: 'apiKeysColCreated',
  last_used_at: 'apiKeysColLastUsed',
  is_active: 'apiKeysColStatus',
};

/** Header cells as sort links that keep the rest of the address (`?tab=apiKeys`). */
function useSortColumns(): { activeSort: string; columns: DataListColumn[] } {
  const t = useTranslations('Settings');
  const pathname = usePathname();
  const params = useSearchParams();
  const activeSort = params.get('sort') ?? '';
  const sortHref = (sort: string) => {
    const next = new URLSearchParams(params.toString());
    next.set('sort', sort);
    return `${pathname}?${next.toString()}`;
  };
  const columns: DataListColumn[] = [
    ...SORT_KEYS.map((key) => {
      const { next, direction } = resolveSortLink([key, `-${key}`], activeSort);
      return { label: t(COLUMN_LABEL[key]), sort: { href: sortHref(next), direction } };
    }),
    { label: '', align: 'right' },
  ];
  return { activeSort, columns };
}

type RowProps = Pick<Props, 'onDelete' | 'formatDate'> & { apiKey: ApiKey };

/** One key. On phones the trail carries status and Delete; from 860px up the columns do. */
function ApiKeyRow({ apiKey: key, onDelete, formatDate }: RowProps) {
  const t = useTranslations('Settings');
  const status = (
    <Badge variant={key.is_active ? 'completed' : 'outline'}>
      {key.is_active ? t('apiKeysStatusActive') : t('apiKeysStatusInactive')}
    </Badge>
  );
  const deleteButton = (
    <Button type="button" variant="ghost" size="sm" onClick={() => onDelete(key)}>
      {t('apiKeysDeleteAction')}
    </Button>
  );
  return (
    <DataListRow
      template={TEMPLATE}
      mobileSplit
      mobileTrail={
        <>
          {status}
          {deleteButton}
        </>
      }
      mobileMeta={t('apiKeysCardMeta', {
        created: formatDate(key.created_at),
        lastUsed: formatDate(key.last_used_at),
      })}
    >
      <DataListTitle>{key.name}</DataListTitle>
      <DataListCell mono>{formatDate(key.created_at)}</DataListCell>
      <DataListCell mono>{formatDate(key.last_used_at)}</DataListCell>
      <DataListCell>{status}</DataListCell>
      <DataListCell align="right">{deleteButton}</DataListCell>
    </DataListRow>
  );
}

/**
 * Keys as the one list pattern (DataList). The sort lives in the address
 * (`?sort=name` / `?sort=-name`), as on every other list, so the header cells
 * are links and the order survives a reload.
 */
export function ApiKeyManagerList({ apiKeys, isLoading, onDelete, formatDate }: Props) {
  const t = useTranslations('Settings');
  const { activeSort, columns } = useSortColumns();

  if (isLoading) {
    return (
      <SettingsCard title={t('apiKeysListTitle')}>
        <div role="status" aria-busy="true" className="flex flex-col gap-3 px-[18px] py-3.5">
          <span className="sr-only">{t('apiKeysLoading')}</span>
          <Skeleton className="h-3 w-1/2" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </SettingsCard>
    );
  }

  return (
    <section aria-labelledby="api-keys-list-title">
      <h2
        id="api-keys-list-title"
        className="m-0 mb-3 font-[family-name:var(--serif)] text-xl font-normal tracking-[-0.02em] text-[var(--ink)]"
      >
        {t('apiKeysListTitle')}
      </h2>
      <DataList
        columns={columns}
        template={TEMPLATE}
        empty={<EmptyState title={t('apiKeysEmptyTitle')} description={t('apiKeysEmptyHint')} />}
      >
        {sortApiKeys(apiKeys, activeSort).map((key) => (
          <ApiKeyRow key={key.id} apiKey={key} onDelete={onDelete} formatDate={formatDate} />
        ))}
      </DataList>
    </section>
  );
}
