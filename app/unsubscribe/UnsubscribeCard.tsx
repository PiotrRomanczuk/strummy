import { useTranslations } from 'next-intl';

import { AuthNotice } from '@/components/auth/AuthNotice';
import { UnsubscribeActions, UnsubscribeBrand } from './UnsubscribeCard.Actions';
import type { UnsubscribeView } from './unsubscribe.helpers';

interface UnsubscribeCardProps {
  view: UnsubscribeView;
  isSignedIn: boolean;
}

type Translate = ReturnType<typeof useTranslations<'Unsubscribe'>>;

/** Glyph, title and lead sentence for the three branches of the page. */
function getCopy(t: Translate, view: UnsubscribeView) {
  if (view.kind === 'error') {
    return {
      glyph: '!',
      title: t(`errors.${view.messageKey}.title`),
      lead: t(`errors.${view.messageKey}.lead`),
    };
  }
  if (view.kind === 'success') {
    return {
      glyph: '✓',
      title: t('successTitle'),
      lead: view.type ? t('successTypeLead') : t('successGenericLead'),
    };
  }
  return { glyph: '@', title: t('emptyTitle'), lead: t('emptyLead') };
}

/** Design v2 `/unsubscribe` (1a–1f): brand, one state glyph, serif title, one sentence, actions. */
export function UnsubscribeCard({ view, isSignedIn }: UnsubscribeCardProps) {
  const t = useTranslations('Unsubscribe');
  const copy = getCopy(t, view);

  return (
    <div className="w-full max-w-[440px]">
      <UnsubscribeBrand />

      <section className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)] px-6 pb-7 pt-9 shadow-[var(--shadow-md)] sm:px-[34px]">
        <AuthNotice
          tone={view.kind === 'error' ? 'error' : view.kind === 'success' ? 'success' : 'neutral'}
          glyph={view.kind === 'empty' ? copy.glyph : undefined}
          title={copy.title}
          message={copy.lead}
        />

        {view.kind === 'success' && view.type && (
          <div className="mt-4 rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] px-3.5 py-3">
            <p className="text-sm font-semibold">{t(`types.${view.type}.label`)}</p>
            <p className="mt-1 text-[13px] text-[var(--ink-4)]">
              {t(`types.${view.type}.description`)}
            </p>
          </div>
        )}

        <UnsubscribeActions isSignedIn={isSignedIn} />

        {view.kind === 'success' && view.type && (
          <p className="mt-3.5 text-center text-[13px] text-[var(--ink-4)]">
            {t('resubscribeNote')}
          </p>
        )}
        {view.kind === 'error' && view.code && (
          <p className="mt-3.5 text-center font-mono text-[13px] text-[var(--ink-4)]">
            {t('errorCode', { code: view.code })}
          </p>
        )}
      </section>
    </div>
  );
}
