import type { TeacherLeadListItem } from '@/lib/services/teacher-leads-queries';

const linkClass = 'underline-offset-4 hover:underline';

export const TeacherLeadsEmailLink = ({ email }: { email: string }) => (
  <a href={`mailto:${email}`} className={linkClass}>
    {email}
  </a>
);

export const TeacherLeadsPhoneLink = ({ phone }: { phone: string }) => (
  <a href={`tel:${phone.replace(/\s/g, '')}`} className={linkClass}>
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
    <span className="flex min-h-11 items-center break-all">
      <TeacherLeadsEmailLink email={lead.email} />
    </span>
    {lead.phone && (
      <span className="flex min-h-11 items-center">
        <TeacherLeadsPhoneLink phone={lead.phone} />
      </span>
    )}
    {lead.preferred_time && <span>{lead.preferred_time}</span>}
  </div>
);
