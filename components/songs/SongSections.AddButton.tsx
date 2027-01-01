'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { EditSongSectionModal } from './EditSongSectionModal';

type Props = { songId: string };

/** "+ Add section" with its dialog; sits in the header of the song map card and of the sections card. */
export const SongSectionAddButton = ({ songId }: Props) => {
  const t = useTranslations('Songs');
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        data-testid="add-section-button"
        onClick={() => setIsOpen(true)}
      >
        + {t('addSection')}
      </Button>
      {isOpen && (
        <EditSongSectionModal songId={songId} section={null} onClose={() => setIsOpen(false)} />
      )}
    </>
  );
};
