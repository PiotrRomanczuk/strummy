'use client';

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

type Props = {
  assignmentId: string;
  hasHistory: boolean;
  canCancel: boolean;
  isTemplatePending: boolean;
  onSaveTemplate: () => void;
  onOpenHistory: () => void;
  onCancel: () => void;
};

/** Manager actions: Edit, then save as template / history / cancel under "More". */
export const AssignmentDetailMoreMenu = ({
  assignmentId,
  hasHistory,
  canCancel,
  isTemplatePending,
  onSaveTemplate,
  onOpenHistory,
  onCancel,
}: Props) => {
  const t = useTranslations('Assignments');
  return (
    <div className="flex items-center gap-2">
      <Button asChild variant="secondary" size="sm">
        <Link href={`/dashboard/assignments/${assignmentId}/edit`}>{t('detailEditLink')}</Link>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="sm">
            {t('detailMoreMenu')}
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem disabled={isTemplatePending} onSelect={onSaveTemplate}>
            {t('detailSaveAsTemplateButton')}
          </DropdownMenuItem>
          {hasHistory && (
            <DropdownMenuItem onSelect={onOpenHistory}>{t('detailViewHistory')}</DropdownMenuItem>
          )}
          {canCancel && (
            <DropdownMenuItem variant="destructive" onSelect={onCancel}>
              {t('statusActionsCancelAssignment')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
