'use client';

import { useState, useEffect } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { logger } from '@/lib/logger';
import { ApiKeyManagerDeleteDialog } from './ApiKeyManager.DeleteDialog';
import { ApiKeyManagerNewKeyBanner } from './ApiKeyManager.NewKeyBanner';
import { ApiKeyManagerCreateForm } from './ApiKeyManager.CreateForm';
import { ApiKeyManagerList } from './ApiKeyManager.List';
import type { ApiKey, NewKeyResponse } from './api-key-manager.types';

export function ApiKeyManager() {
  const t = useTranslations('Settings');
  const locale = useLocale();
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [showNewKey, setShowNewKey] = useState<NewKeyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ApiKey | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    fetchApiKeys();
  }, []);

  async function fetchApiKeys() {
    try {
      setLoading(true);
      const response = await fetch('/api/api-keys');

      if (!response.ok) {
        throw new Error(t('apiKeysFetchError'));
      }

      const data = await response.json();
      setApiKeys(data);
      setListError(null);
    } catch (err) {
      setListError(err instanceof Error ? err.message : t('apiKeysGenericError'));
      logger.error('Error fetching API keys:', err);
    } finally {
      setLoading(false);
    }
  }

  async function createApiKey(e: React.FormEvent) {
    e.preventDefault();

    if (!newKeyName.trim()) {
      setError(t('apiKeysNameRequired'));
      return;
    }

    try {
      setCreating(true);
      setError(null);

      const response = await fetch('/api/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || t('apiKeysCreateError'));
      }

      const newKey = await response.json();
      setShowNewKey(newKey);
      setNewKeyName('');
      setSuccess(t('apiKeysCreateSuccess'));
      await fetchApiKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('apiKeysGenericError'));
      logger.error('Error creating API key:', err);
    } finally {
      setCreating(false);
    }
  }

  async function deleteApiKey(key: ApiKey) {
    setDeleteTarget(null);
    try {
      const response = await fetch(`/api/api-keys/${key.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error(t('apiKeysDeleteError'));
      }

      setSuccess(t('apiKeysDeleteSuccess'));
      setError(null);
      await fetchApiKeys();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('apiKeysGenericError'));
      logger.error('Error deleting API key:', err);
    }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return t('apiKeysNever');
    return new Date(dateString).toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className="max-w-[760px] space-y-4">
      {listError && (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{listError}</span>
            <Button type="button" variant="link" size="sm" onClick={fetchApiKeys}>
              {t('apiKeysRetry')}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {success && (
        <Alert role="status">
          <AlertDescription className="text-success">{success}</AlertDescription>
        </Alert>
      )}

      {showNewKey && (
        <ApiKeyManagerNewKeyBanner
          newKey={showNewKey}
          onCopy={() => {
            navigator.clipboard.writeText(showNewKey.key);
            setSuccess(t('apiKeysCopiedToClipboard'));
          }}
          onClose={() => setShowNewKey(null)}
        />
      )}

      <ApiKeyManagerCreateForm
        value={newKeyName}
        onChange={setNewKeyName}
        onSubmit={createApiKey}
        isCreating={creating}
      />

      <ApiKeyManagerList
        apiKeys={apiKeys}
        isLoading={loading}
        onDelete={setDeleteTarget}
        formatDate={formatDate}
      />

      <ApiKeyManagerDeleteDialog
        target={deleteTarget}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={deleteApiKey}
      />
    </div>
  );
}
