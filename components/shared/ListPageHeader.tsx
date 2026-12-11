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
  /** Mono kicker above the title. */
  eyebrow?: string;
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
  /** Centre title and subtitle (single-column cards such as invitation states). */
  isCentered?: boolean;
  /** Optional overrides for screens with a different header geometry. */
  className?: string;
  titleClassName?: string;
  /** Extra classes for the actions wrapper; `contents` lets a wide child (an inline card) wrap onto its own line. */
  actionsClassName?: string;
}

const titleBase = 'font-serif font-normal text-[34px] tracking-[-0.02em] leading-none';

function HeaderActions({
  action,
  extraActions,
  actionsClassName,
}: Pick<ListPageHeaderProps, 'action' | 'extraActions' | 'actionsClassName'>) {
  const Icon = action?.icon ?? Plus;
  const look = 'gap-2 bg-gradient-to-br from-primary to-primary/80 shadow-lg shadow-primary/10';
  return (
    <div className={cn('flex items-center gap-2', actionsClassName)}>
      {extraActions}
      {action &&
        (action.href ? (
          <Button asChild className={look}>
            <Link href={action.href}>
              <Icon className="h-4 w-4" />
              {action.label}
            </Link>
          </Button>
        ) : (
          <Button onClick={action.onClick} className={look}>
            <Icon className="h-4 w-4" />
            {action.label}
          </Button>
        ))}
    </div>
  );
}

function HeaderTitle({
  title,
  eyebrow,
  subtitle,
  count,
  countLabel = 'total',
  titleExtra,
  titleClassName,
}: ListPageHeaderProps) {
  const heading = <h1 className={cn(titleBase, titleClassName)}>{title}</h1>;
  return (
    <>
      {eyebrow && (
        <div className="mb-1 font-mono text-[11px] tracking-[.16em] text-muted-foreground uppercase">
          {eyebrow}
        </div>
      )}
      {titleExtra ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {heading}
          {titleExtra}
        </div>
      ) : (
        heading
      )}
      {subtitle ? (
        <div className="text-muted-foreground text-[13px] mt-1.5">{subtitle}</div>
      ) : count !== undefined ? (
        <div className="text-muted-foreground text-[13px] mt-1.5">
          {count} {countLabel}
        </div>
      ) : null}
    </>
  );
}

export function ListPageHeader(props: ListPageHeaderProps) {
  const { leading, isCentered = false, className } = props;
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-4', className)}>
      {leading}
      <div className={cn(leading && 'min-w-0 flex-1', isCentered && 'w-full text-center')}>
        <HeaderTitle {...props} />
      </div>
      <HeaderActions {...props} />
    </div>
  );
}
