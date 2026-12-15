import { useTranslations } from 'next-intl';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { AlertCircle, CheckCircle2, AlertTriangle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface FormAlertProps {
  type?: 'error' | 'success' | 'warning' | 'info';
  message: string;
  title?: string;
  dismissable?: boolean;
  onDismiss?: () => void;
}

const iconMap = { error: AlertCircle, success: CheckCircle2, warning: AlertTriangle, info: Info };

/**
 * Design v2 (1h/1i): a tinted bar, border and text in one tone. Brand tokens
 * (`--danger`, `--success`, `--info`, `--gold`) apply under `.theme-strummy`;
 * elsewhere the shadcn tokens stand in.
 */
const toneClasses = {
  error:
    'border-[var(--danger,var(--destructive))] bg-[color-mix(in_srgb,var(--danger,var(--destructive))_12%,transparent)] text-[var(--danger,var(--destructive))]',
  success:
    'border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] text-[var(--success)]',
  warning:
    'border-[var(--gold-dim,var(--warning))] bg-[var(--gold-tint,color-mix(in_srgb,var(--warning)_14%,transparent))] text-[var(--ink-2,var(--foreground))]',
  info: 'border-[var(--info,var(--primary))] bg-[color-mix(in_srgb,var(--info,var(--primary))_12%,transparent)] text-[var(--info,var(--primary))]',
};

/**
 * FormAlert - Consistent alert/message display for forms (default tone: error)
 * @example
 * <FormAlert type="error" title="Error" message="Something went wrong" />
 * <FormAlert type="success" message="Saved" dismissable onDismiss={() => {}} />
 */
export default function FormAlert({
  type = 'error',
  message,
  title,
  dismissable = false,
  onDismiss,
}: FormAlertProps) {
  const tA11y = useTranslations('A11y');
  const Icon = iconMap[type];

  return (
    <Alert
      role={type === 'error' ? 'alert' : 'status'}
      data-tone={type}
      className={cn(
        'rounded-[9px] [&_[data-slot=alert-description]]:text-current',
        toneClasses[type]
      )}
      aria-live={type === 'error' ? 'assertive' : 'polite'}
    >
      <Icon aria-hidden="true" />
      {title && <AlertTitle>{title}</AlertTitle>}
      <AlertDescription>{message}</AlertDescription>
      {dismissable && (
        <button
          type="button"
          onClick={onDismiss}
          className="absolute right-2 top-2 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
          aria-label={tA11y('dismissAlert')}
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </Alert>
  );
}
