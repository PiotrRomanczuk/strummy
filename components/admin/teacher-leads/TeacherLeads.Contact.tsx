import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';
import { cn } from '@/lib/utils';

const linkClass = 'underline-offset-4 hover:underline';
// On phones the anchor itself has to be the 44 px target; a taller wrapper takes no taps.
const touchClass = 'inline-flex min-h-11 items-center';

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
}) => (
  <a href={`tel:${phone.replace(/\s/g, '')}`} className={cn(linkClass, className)}>
    {phone}
  </a>
);

/** The desktop contact column: address over phone, both in full. */
export const TeacherLeadsContactCell = ({ lead }: { lead: TeacherLeadListItem }) => (
  <div className="flex flex-col gap-1 whitespace-normal">
    <span className="break-all">
      <TeacherLeadsEmailLink email={lead.email} />
    </span>
    <span className="break-words">
      {lead.phone ? <TeacherLeadsPhoneLink phone={lead.phone} /> : '—'}
    </span>
  </div>
);

/** What the hidden columns hold, stacked under the name on phones. */
export const TeacherLeadsMobileContact = ({ lead }: { lead: TeacherLeadListItem }) => (
  <div className="flex flex-col gap-1 break-words">
    <TeacherLeadsEmailLink email={lead.email} className={cn(touchClass, 'break-all')} />
    {lead.phone && <TeacherLeadsPhoneLink phone={lead.phone} className={touchClass} />}
    {lead.preferred_time && <span>{lead.preferred_time}</span>}
  </div>
);
