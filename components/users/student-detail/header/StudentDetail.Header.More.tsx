'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  Calendar,
  ChevronDown,
  Ellipsis,
  Download,
  Grid3x3,
  KeyRound,
  Pencil,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { isModuleEnabled } from '@/lib/config/modules';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

import { ArchiveDialog, useStudentStatusSave } from '../../ArchiveStudentButton';
import { DeleteShadowDialog } from './DeleteShadowDialog';
import { HeaderExportItems } from './StudentDetail.Header.Export';

type Props = {
  studentId: string;
  /** Profile without an account: scheduling moves into the menu. */
  isShadow: boolean;
  /**
   * An anonymised profile is kept with its lessons and billing, and the
   * database refuses to delete it: no "Delete profile" then.
   */
  isAnonymized?: boolean;
  /** Admin, or a teacher who teaches this student: edit, archive / restore (#1178). */
  canEditProfile: boolean;
  /** Admin: the sign-in account page. */
  canSeeAccount: boolean;
  isArchived: boolean;
};

/** The "More" menu of the student card header (design v2 1b). */
export const HeaderMore = ({
  studentId,
  isShadow,
  isAnonymized = false,
  canEditProfile,
  canSeeAccount,
  isArchived,
}: Props) => {
  const t = useTranslations('Users');
  const [isArchiveOpen, setIsArchiveOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const archive = useStudentStatusSave(studentId, setIsArchiveOpen);
  const base = `/dashboard/users/${studentId}`;
  const hasSongs = isModuleEnabled('songs');
  const hasSkills = isModuleEnabled('skills');
  const canDelete = isShadow && !isAnonymized;
  const canArchive = canEditProfile && !isArchived;
  // With other modules off a teacher who cannot edit has nothing in the menu.
  if (!isShadow && !hasSongs && !hasSkills && !canEditProfile && !canSeeAccount) return null;

  return (
    <div className="flex flex-col items-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" data-testid="header-more">
            {/* Phone (design v2 1f): "···" beside the name; the label stays for screen readers. */}
            <span className="max-md:sr-only">{t('detailMoreLabel')}</span>
            <ChevronDown aria-hidden="true" className="max-md:hidden" />
            <Ellipsis aria-hidden="true" className="md:hidden" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {isShadow && isModuleEnabled('lessons') && (
            <DropdownMenuItem asChild>
              <Link href={`/dashboard/lessons/new?studentId=${encodeURIComponent(studentId)}`}>
                <Calendar aria-hidden="true" /> {t('detailScheduleLessonLink')}
              </Link>
            </DropdownMenuItem>
          )}
          {hasSongs && (
            <DropdownMenuItem asChild>
              <Link href={`${base}/import`}>
                <Download aria-hidden="true" /> {t('detailImportSongsLink')}
              </Link>
            </DropdownMenuItem>
          )}
          {hasSkills && (
            <DropdownMenuItem asChild>
              <Link href={`${base}/chord-map`}>
                <Grid3x3 aria-hidden="true" /> {t('detailChordMapLink')}
              </Link>
            </DropdownMenuItem>
          )}
          {canEditProfile && (
            <DropdownMenuItem asChild>
              <Link href={`${base}/edit`}>
                <Pencil aria-hidden="true" /> {t('detailEditLink')}
              </Link>
            </DropdownMenuItem>
          )}
          {canEditProfile && <HeaderExportItems studentId={studentId} />}
          {canSeeAccount && (
            <DropdownMenuItem asChild>
              <Link href={`${base}/account`}>
                <KeyRound aria-hidden="true" /> {t('detailAccountLink')}
              </Link>
            </DropdownMenuItem>
          )}
          {canEditProfile && (
            <DropdownMenuItem
              onSelect={() => (isArchived ? archive.save('active') : setIsArchiveOpen(true))}
            >
              {isArchived ? <RotateCcw aria-hidden="true" /> : <Archive aria-hidden="true" />}
              {isArchived ? t('restoreStudentButton') : t('archiveStudentButton')}
            </DropdownMenuItem>
          )}
          {canDelete && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setIsDeleteOpen(true)}>
                <Trash2 aria-hidden="true" /> {t('detailDeleteProfileLabel')}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {archive.error && !isArchiveOpen && (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {archive.error}
        </p>
      )}
      {canArchive && (
        <ArchiveDialog
          isOpen={isArchiveOpen}
          onOpenChange={setIsArchiveOpen}
          error={archive.error}
          isPending={archive.isPending}
          onConfirm={() => archive.save('archived')}
        />
      )}
      {canDelete && (
        <DeleteShadowDialog
          userId={studentId}
          isOpen={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          onArchive={canArchive ? () => setIsArchiveOpen(true) : undefined}
        />
      )}
    </div>
  );
};
