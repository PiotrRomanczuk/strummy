import Link from 'next/link';
import { LucideIcon, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ListPageHeaderAction {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
}

interface ListPageHeaderProps {
  title: string;
  /** Text, or a node (a meta line with icons); a string keeps the default look. */
  subtitle?: React.ReactNode;
  count?: number;
  countLabel?: string;
  action?: ListPageHeaderAction;
  extraActions?: React.ReactNode;
  /** Optional: avatar or icon rendered before the title block. */
  leading?: React.ReactNode;
  /** Optional: badges rendered on the title's line. */
  titleExtra?: React.ReactNode;
  /** Optional overrides for screens with a different header geometry. */
  className?: string;
  titleClassName?: string;
}

export function ListPageHeader({
  title,
  subtitle,
  count,
  countLabel = 'total',
  action,
  extraActions,
  leading,
  titleExtra,
  className,
  titleClassName,
}: ListPageHeaderProps) {
  const Icon = action?.icon ?? Plus;

  return (
    <div className={cn('flex items-end justify-between gap-4', className)}>
      {leading}
      <div className={cn(leading && 'min-w-0 flex-1')}>
        {titleExtra ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1
              className={cn(
                'font-serif font-normal text-[34px] tracking-[-0.02em] leading-none',
                titleClassName
              )}
            >
              {title}
            </h1>
            {titleExtra}
          </div>
        ) : (
          <h1
            className={cn(
              'font-serif font-normal text-[34px] tracking-[-0.02em] leading-none',
              titleClassName
            )}
          >
            {title}
          </h1>
        )}
        {subtitle ? (
          <div className="text-muted-foreground text-[13px] mt-1.5">{subtitle}</div>
        ) : count !== undefined ? (
          <div className="text-muted-foreground text-[13px] mt-1.5">
            {count} {countLabel}
          </div>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        {extraActions}
        {action &&
          (action.href ? (
            <Button
              asChild
              className="gap-2 bg-gradient-to-br from-primary to-primary/80 shadow-lg shadow-primary/10"
            >
              <Link href={action.href}>
                <Icon className="h-4 w-4" />
                {action.label}
              </Link>
            </Button>
          ) : (
            <Button
              onClick={action.onClick}
              className="gap-2 bg-gradient-to-br from-primary to-primary/80 shadow-lg shadow-primary/10"
            >
              <Icon className="h-4 w-4" />
              {action.label}
            </Button>
          ))}
      </div>
    </div>
  );
}
