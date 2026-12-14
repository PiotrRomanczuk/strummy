'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { SettingsCardFooter } from '../Settings.Card';

/** `clean` nothing changed · `dirty` unsaved edits · `saving` request running · `saved` just saved · `error` the save failed. */
export type SaveState = 'clean' | 'dirty' | 'saving' | 'saved' | 'error';

type Props = {
  state: SaveState;
  /** Shown in the footer when `state` is `error`. */
  error?: string;
  /** Overrides the button label ("Zapisz" on the billing rules card). */
  label?: string;
  /** Overrides the label while saving. */
  savingLabel?: string;
};

/** Footer of a form card: save-state text on the left, submit button on the right (sticky on a phone). */
export function SettingsSaveFooter({ state, error, label, savingLabel }: Props) {
  const t = useTranslations('Settings');
  const isSaving = state === 'saving';

  return (
    <SettingsCardFooter sticky>
      {state === 'dirty' && (
        <span className="mr-auto text-[13px] text-[var(--ink-3)]">{t('saveStateDirty')}</span>
      )}
      {state === 'saved' && (
        <span role="status" className="mr-auto text-[13px] text-[var(--success)]">
          ✓ {t('savedConfirmation')}
        </span>
      )}
      {state === 'error' && error && (
        <span role="alert" className="mr-auto text-[13px] text-[var(--danger)]">
          {error}
        </span>
      )}
      <Button type="submit" disabled={isSaving}>
        {isSaving && <Loader2 className="animate-spin" aria-hidden="true" />}
        {isSaving ? (savingLabel ?? t('saveButtonSaving')) : (label ?? t('saveButtonDefault'))}
      </Button>
    </SettingsCardFooter>
  );
}
