import { useTranslations } from 'next-intl';

const KEYS = {
  infakt: 'methodInfakt',
  transfer: 'methodTransfer',
  cash: 'methodCash',
  other: 'methodOther',
} as const;

/** The reader's word for how a sale was paid (`payment_method`); a dash when unknown. */
export function useMethodLabel(): (method: string | null) => string {
  const t = useTranslations('TeacherFinance');
  return (method) => {
    const key = KEYS[method as keyof typeof KEYS];
    return key ? t(key) : t('methodNone');
  };
}
