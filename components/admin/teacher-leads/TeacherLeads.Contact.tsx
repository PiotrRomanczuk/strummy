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

/** What the hidden columns hold, stacked under the name on phones. */
export const TeacherLeadsMobileContact = ({ lead }: { lead: TeacherLeadListItem }) => (
  <div className="flex flex-col gap-1 break-words">
    <span>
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
