import { FileSpreadsheet, FileText } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { DropdownMenuItem } from '@/components/ui/dropdown-menu';

/** Two downloads in the "More" menu: the student's report and all of their data. */
export const HeaderExportItems = ({ studentId }: { studentId: string }) => {
  const t = useTranslations('Users');
  const href = `/api/exports/student/${studentId}`;
  return (
    <>
      <DropdownMenuItem asChild>
        <a href={`${href}?format=pdf`} download>
          <FileText aria-hidden="true" /> {t('detailExportPdfLink')}
        </a>
      </DropdownMenuItem>
      <DropdownMenuItem asChild>
        <a href={`${href}?format=xlsx`} download>
          <FileSpreadsheet aria-hidden="true" /> {t('detailExportXlsxLink')}
        </a>
      </DropdownMenuItem>
    </>
  );
};
