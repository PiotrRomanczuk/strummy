'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

import { SongRequestModal } from './SongRequestModal';

export function SongRequestButton() {
  const t = useTranslations('Songs');
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <>
      <Button variant="secondary" onClick={() => setIsModalOpen(true)}>
        {t('requestSongAction')}
      </Button>
      <SongRequestModal open={isModalOpen} onOpenChange={setIsModalOpen} />
    </>
  );
}
