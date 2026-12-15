'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { SongSection } from '@/components/songs/types';
import { Card, CardHeader } from './SongPrimitives';
import { EditSongSectionModal } from './EditSongSectionModal';
import { SongSectionAddButton } from './SongSections.AddButton';

type Props = {
  songId: string;
  sections: SongSection[];
  canEdit: boolean;
};

const SectionItem = ({
  section,
  onEdit,
}: {
  section: SongSection;
  onEdit: (() => void) | null;
}) => {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  return (
    <div data-testid={`song-section-${section.id}`}>
      <div className="mb-2 flex items-center justify-between">
        <strong className="font-mono text-xs uppercase text-[var(--ink-3)]">
          {d(`sectionType.${section.section_type}`)} {section.section_number}
        </strong>
        {onEdit && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            data-testid="edit-section-button"
            onClick={onEdit}
          >
            {t('editSectionLink')}
          </Button>
        )}
      </div>
      {section.chords && section.chords.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {section.chords.map((chord, i) => (
            <span
              key={`${chord}-${i}`}
              className="rounded-full border border-[var(--rule)] bg-[var(--paper)] px-[9px] py-1 font-mono text-xs text-[var(--ink-2)]"
            >
              {chord}
            </span>
          ))}
        </div>
      )}
      {section.lyrics && (
        <pre className="m-0 whitespace-pre-wrap font-sans text-[13px] text-[var(--ink-3)]">
          {section.lyrics}
        </pre>
      )}
    </div>
  );
};

export const SongSectionsCard = ({ songId, sections, canEdit }: Props) => {
  const t = useTranslations('Songs');
  const [editingSection, setEditingSection] = useState<SongSection | null>(null);

  return (
    <div data-testid="song-sections">
      <Card>
        <CardHeader
          eyebrow={t('formEyebrow')}
          title={t('sectionsTitle')}
          action={canEdit ? <SongSectionAddButton songId={songId} /> : undefined}
        />
        <div className="px-5 pb-[22px] md:px-6">
          {sections.length === 0 ? (
            <p className="m-0 text-[var(--ink-4)]">{t('noSectionsFound')}</p>
          ) : (
            <div className="flex flex-col gap-4">
              {sections.map((section) => (
                <SectionItem
                  key={section.id}
                  section={section}
                  onEdit={canEdit ? () => setEditingSection(section) : null}
                />
              ))}
            </div>
          )}
        </div>
      </Card>
      {editingSection && (
        <EditSongSectionModal
          songId={songId}
          section={editingSection}
          onClose={() => setEditingSection(null)}
        />
      )}
    </div>
  );
};
