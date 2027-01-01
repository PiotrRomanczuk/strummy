'use client';

import { useCallback, useState, useTransition } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

import { unlockAccount, type LockedAccount } from '@/app/actions/admin/lockout';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import {
  adminCardClass,
  adminEyebrowClass,
  adminMonoClass,
  adminRowClass,
} from './admin-card.styles';

type Notice = { kind: 'done'; name: string } | { kind: 'failed' };

/**
 * "Locked accounts": hidden when nobody is locked out; each row unlocks in
 * place and the card says what happened (in progress, done, failed).
 */
export const LockedAccountsCard = ({ accounts }: { accounts: LockedAccount[] }) => {
  const t = useTranslations('AdminDashboard.locked');
  const format = useFormatter();
  const [rows, setRows] = useState(accounts);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [, startTransition] = useTransition();

  const handleUnlock = useCallback((account: LockedAccount) => {
    setNotice(null);
    setPendingId(account.id);
    startTransition(async () => {
      try {
        const result = await unlockAccount(account.id);
        if (!result.success) return setNotice({ kind: 'failed' });
        setRows((prev) => prev.filter((row) => row.id !== account.id));
        setNotice({ kind: 'done', name: account.fullName ?? account.email ?? '' });
      } catch {
        setNotice({ kind: 'failed' });
      } finally {
        setPendingId(null);
      }
    });
  }, []);

  if (rows.length === 0 && !notice) return null;
  const until = (iso: string) =>
    format.dateTime(new Date(iso), {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Warsaw',
    });

  return (
    <section className={cn(adminCardClass, 'p-0')}>
      <div className="flex items-baseline justify-between border-b border-[var(--rule)] px-5 py-3.5">
        <div>
          <div className={adminEyebrowClass}>{t('eyebrow')}</div>
          <div className="text-[14px] font-semibold">{t('title')}</div>
        </div>
        <span className={adminMonoClass}>{rows.length}</span>
      </div>
      <div data-testid="locked-accounts-list">
        {rows.map((account) => (
          <div
            key={account.id}
            data-testid={`locked-account-${account.id}`}
            className={adminRowClass}
          >
            <div className="min-w-0 flex-1">
              <div className="truncate text-[12px] font-medium">
                {account.fullName ?? account.email}
              </div>
              <div className="text-[11px] text-[var(--ink-4)]">
                {t('detail', {
                  count: account.failedLoginAttempts,
                  until: until(account.lockedUntil),
                })}
              </div>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid={`unlock-account-${account.id}`}
              disabled={pendingId === account.id}
              onClick={() => handleUnlock(account)}
            >
              {pendingId === account.id ? t('unlocking') : t('unlock')}
            </Button>
          </div>
        ))}
      </div>
      {notice && (
        <div
          role={notice.kind === 'done' ? 'status' : 'alert'}
          data-testid={notice.kind === 'done' ? 'locked-accounts-done' : 'locked-accounts-error'}
          className={cn(
            'px-5 py-2.5 text-[12px]',
            notice.kind === 'done' ? 'text-[var(--success)]' : 'text-[var(--danger)]'
          )}
        >
          {notice.kind === 'done' ? t('done', { name: notice.name }) : t('failed')}
        </div>
      )}
    </section>
  );
};
