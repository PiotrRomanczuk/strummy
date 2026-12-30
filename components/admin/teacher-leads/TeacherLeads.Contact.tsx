import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';
import { cn } from '@/lib/utils';

import { phoneHref } from './teacher-leads.helpers';

const linkClass = 'underline-offset-4 hover:underline';
// On phones the anchor itself has to be the 44 px target; a taller wrapper takes no taps.
const touchClass = 'inline-flex min-h-11 items-center';
// The desktop grid also serves touch screens (tablets), where the same target is needed.
const coarseTouchClass =
  'pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center';

export const TeacherLeadsEmailLink = ({
  email,
  className,
}: {
  email: string;
  className?: string;
}) => (
  <a href={`mailto:${email}`} className={cn(linkClass, className)}>
    {email}
  </a>
);

export const TeacherLeadsPhoneLink = ({
  phone,
  className,
}: {
  phone: string;
  className?: string;
}) => {
  const href = phoneHref(phone);
  if (!href) return <span>{phone}</span>;
  return (
    <a href={href} className={cn(linkClass, className)}>
      {phone}
    </a>
  );
};

/** The desktop contact column: address over phone, both in full. */
export const TeacherLeadsContactCell = ({ lead }: { lead: TeacherLeadListItem }) => (
  <div className="flex flex-col gap-1 whitespace-normal">
    <span className="break-all">
      <TeacherLeadsEmailLink email={lead.email} className={coarseTouchClass} />
    </span>
    <span className="break-words">
      {lead.phone ? <TeacherLeadsPhoneLink phone={lead.phone} className={coarseTouchClass} /> : '—'}
    </span>
  </div>
);

/** What the hidden columns hold, stacked under the name on phones. */
export const TeacherLeadsMobileContact = ({
  lead,
  timeLabel,
}: {
  lead: TeacherLeadListItem;
  /** The column header is hidden here, so the time has to name itself. */
  timeLabel: string;
}) => (
  <div className="flex flex-col gap-1 break-words">
    <TeacherLeadsEmailLink email={lead.email} className={cn(touchClass, 'break-all')} />
    {lead.phone && <TeacherLeadsPhoneLink phone={lead.phone} className={touchClass} />}
    {lead.preferred_time && <span>{`${timeLabel}: ${lead.preferred_time}`}</span>}
  </div>
);
