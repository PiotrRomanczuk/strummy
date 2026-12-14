import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Hand,
  Star,
  type LucideIcon,
} from 'lucide-react';

export type NotificationCategory = 'lessons' | 'practice' | 'system';

type KindMeta = { icon: LucideIcon; tone: string; category: NotificationCategory };

const SYSTEM: KindMeta = { icon: Bell, tone: 'text-[var(--ink-3)]', category: 'system' };

/** Activity-feed kinds (design v2 table D): a tile tone and a filter category per type. */
export const kindMeta = (type: string, variant: string | null): KindMeta => {
  if (variant === 'error' || type.includes('overdue'))
    return { icon: AlertTriangle, tone: 'text-[var(--danger)]', category: 'practice' };
  if (type.startsWith('lesson'))
    return { icon: CalendarDays, tone: 'text-[var(--info)]', category: 'lessons' };
  if (type === 'assignment_completed')
    return { icon: CheckCircle2, tone: 'text-[var(--success)]', category: 'practice' };
  if (type.startsWith('assignment'))
    return { icon: ClipboardList, tone: 'text-[var(--gold-2)]', category: 'practice' };
  if (type.includes('mastery') || type.includes('milestone'))
    return { icon: Star, tone: 'text-[var(--gold-2)]', category: 'practice' };
  if (type.includes('welcome'))
    return { icon: Hand, tone: 'text-[var(--gold-2)]', category: 'system' };
  return SYSTEM;
};

export const NotificationKindIcon = ({
  type,
  variant,
}: {
  type: string;
  variant: string | null;
}) => {
  const { icon: Icon, tone } = kindMeta(type, variant);
  return (
    <span
      aria-hidden="true"
      className={`grid size-9 place-items-center rounded-[9px] border border-[var(--rule)] bg-[var(--paper)] ${tone}`}
    >
      <Icon size={16} strokeWidth={1.7} />
    </span>
  );
};
