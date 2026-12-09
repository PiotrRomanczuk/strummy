import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';

import { tabRole } from './lab-tabs.helpers';

/** Translated instrument badges of one tab. */
export async function LabTabRoles({ roles }: { roles: string[] }) {
  const t = await getTranslations('Lab.tabs');
  return (
    <div className="flex flex-wrap gap-1">
      {roles.map((role) => (
        <Badge key={role} variant="outline" className="text-[11px]">
          {t(`role.${tabRole(role)}`)}
        </Badge>
      ))}
    </div>
  );
}
