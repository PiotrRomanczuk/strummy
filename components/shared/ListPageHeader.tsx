import Link from 'next/link';
import { LucideIcon, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

interface ListPageHeaderAction {
  label: string;
  href?: string;
  onClick?: () => void;
  icon?: LucideIcon;
}

interface ListPageHeaderProps {
  title: string;
  /** Small mono line above the title. */
  eyebrow?: string;
  subtitle?: string;
  count?: number;
  countLabel?: string;
  action?: ListPageHeaderAction;
  extraActions?: React.ReactNode;
  /** Extra classes for the actions wrapper; `contents` lets a wide child (an inline card) wrap onto its own line. */
  actionsClassName?: string;
}

export function ListPageHeader({
  title,
  eyebrow,
  subtitle,
  count,
  countLabel = 'total',
  action,
  extraActions,
  actionsClassName,
}: ListPageHeaderProps) {
  const Icon = action?.icon ?? Plus;

  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <div className="font-mono text-[11px] uppercase tracking-[.16em] text-muted-foreground">
            {eyebrow}
          </div>
        )}
        <h1 className="font-serif font-normal text-[34px] tracking-[-0.02em] leading-none">
          {title}
        </h1>
        {subtitle ? (
          <div className="text-muted-foreground text-[13px] mt-1.5">{subtitle}</div>
        ) : count !== undefined ? (
          <div className="text-muted-foreground text-[13px] mt-1.5">
            {count} {countLabel}
          </div>
        ) : null}
      </div>
      <div className={cn('flex items-center gap-2', actionsClassName)}>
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
