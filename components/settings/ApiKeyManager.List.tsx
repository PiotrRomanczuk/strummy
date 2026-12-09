'use client';

import { useTranslations } from 'next-intl';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useSortableTable, type SortDirection } from '@/hooks/useSortableTable';
import { cn } from '@/lib/utils';
import { SettingsCard } from './Settings.Card';
import type { ApiKey } from './api-key-manager.types';

interface Props {
  apiKeys: ApiKey[];
  isLoading: boolean;
  onDelete: (key: ApiKey) => void;
  formatDate: (dateString: string | null) => string;
}

const ACTIVE_BADGE = 'border-transparent bg-success/15 text-success';

export function ApiKeyManagerList({ apiKeys, isLoading, onDelete, formatDate }: Props) {
  const t = useTranslations('Settings');
  const { sortedItems, sortKey, direction, toggleSort } = useSortableTable(apiKeys);

  const status = (key: ApiKey) => (
    <Badge variant="outline" className={cn(key.is_active && ACTIVE_BADGE)}>
      {key.is_active ? t('apiKeysStatusActive') : t('apiKeysStatusInactive')}
    </Badge>
  );
  const deleteButton = (key: ApiKey, className?: string) => (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn('text-destructive hover:text-destructive', className)}
      onClick={() => onDelete(key)}
    >
      {t('apiKeysDeleteAction')}
    </Button>
  );

  return (
    <SettingsCard title={t('apiKeysListTitle')}>
      {isLoading ? (
        <div role="status" aria-busy="true" className="divide-y divide-[var(--rule-2)]">
          <span className="sr-only">{t('apiKeysLoading')}</span>
          {[0, 1].map((row) => (
            <div key={row} className="px-[18px] py-3.5">
              <Skeleton className="h-3 w-1/2 bg-[var(--rule-2)]" />
            </div>
          ))}
        </div>
      ) : apiKeys.length === 0 ? (
        <div className="px-6 py-10 text-center">
          <div className="text-[15px] font-medium text-[var(--ink)]">{t('apiKeysEmptyTitle')}</div>
          <p className="m-0 mt-1 text-[13px] text-[var(--ink-3)]">{t('apiKeysEmptyHint')}</p>
        </div>
      ) : (
        <>
          <Table className="max-md:hidden">
            <TableHeader>
              <TableRow>
                {(
                  [
                    ['name', 'apiKeysColName'],
                    ['created_at', 'apiKeysColCreated'],
                    ['last_used_at', 'apiKeysColLastUsed'],
                    ['is_active', 'apiKeysColStatus'],
                  ] as const
                ).map(([key, label]) => (
                  <SortableTh
                    key={key}
                    sortKey={key}
                    activeSortKey={sortKey}
                    direction={direction}
                    onSort={toggleSort}
                    label={t(label)}
                  />
                ))}
                <TableHead className="w-px">
                  <span className="sr-only">{t('apiKeysColActions')}</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedItems.map((key) => (
                <TableRow key={key.id}>
                  <TableCell className="font-medium">{key.name}</TableCell>
                  <TableCell className="font-[family-name:var(--mono)] text-xs">
                    {formatDate(key.created_at)}
                  </TableCell>
                  <TableCell className="font-[family-name:var(--mono)] text-xs">
                    {formatDate(key.last_used_at)}
                  </TableCell>
                  <TableCell>{status(key)}</TableCell>
                  <TableCell className="text-right">{deleteButton(key)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ul className="m-0 list-none divide-y divide-[var(--rule-2)] p-0 md:hidden">
            {sortedItems.map((key) => (
              <li key={key.id} className="px-[18px] py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <b>{key.name}</b>
                  {status(key)}
                </div>
                <div className="mt-1 font-[family-name:var(--mono)] text-xs text-[var(--ink-4)]">
                  {t('apiKeysCardMeta', {
                    created: formatDate(key.created_at),
                    lastUsed: formatDate(key.last_used_at),
                  })}
                </div>
                {deleteButton(key, 'mt-2 border border-[var(--rule)]')}
              </li>
            ))}
          </ul>
        </>
      )}
    </SettingsCard>
  );
}

interface SortableThProps {
  sortKey: string;
  activeSortKey: string | null;
  direction: SortDirection;
  onSort: (key: string) => void;
  label: string;
}

function SortableTh({ sortKey, activeSortKey, direction, onSort, label }: SortableThProps) {
  const t = useTranslations('Settings');
  const isActive = activeSortKey === sortKey;
  const Icon = isActive ? (direction === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown;

  return (
    <TableHead aria-sort={isActive ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 transition-colors hover:text-foreground',
          isActive ? 'text-foreground' : 'text-muted-foreground'
        )}
        aria-label={t('apiKeysSortBy', { column: label })}
      >
        {label}
        <Icon className="size-3.5" aria-hidden="true" />
      </button>
    </TableHead>
  );
}
