'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { SongSection } from '@/components/songs/types';
import { deleteSongSection, saveSongSection } from '@/app/actions/song-sections';
import { SONG_SECTION_TYPES } from '@/schemas/SongSectionSchema';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';

type Props = {
  songId: string;
  section: SongSection | null;
  onClose: () => void;
};

function readForm(form: HTMLFormElement, songId: string, id: string | undefined) {
  const formData = new FormData(form);
  const text = (name: string) => (formData.get(name) as string | null) ?? '';
  return {
    id,
    song_id: songId,
    section_type: text('section_type') as (typeof SONG_SECTION_TYPES)[number],
    section_number: text('section_number') ? Number(text('section_number')) : null,
    order_position: Number(text('order_position')),
    chords: text('chords')
      .split(/[\s,]+/)
      .filter(Boolean),
    lyrics: text('lyrics') || null,
    // No visible tab/notes fields: hidden inputs carry existing values so an edit keeps them.
    tab_notation: text('tab_notation') || null,
    notes: text('notes') || null,
  };
}

export const EditSongSectionModal = ({ songId, section, onClose }: Props) => {
  const t = useTranslations('Songs');
  const d = useTranslations('Songs.detailPage');
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const finish = (res: { error: string } | { success: true }) => {
    if ('error' in res) {
      setError(res.error);
      setIsLoading(false);
      return;
    }
    router.refresh();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    finish(await saveSongSection(readForm(e.currentTarget, songId, section?.id)));
  };

  const handleDelete = async () => {
    if (!section || !window.confirm(t('sectionModalDeleteConfirm'))) return;
    setIsLoading(true);
    setError('');
    finish(await deleteSongSection({ id: section.id, song_id: songId }));
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-testid="song-section-modal" className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {section ? t('sectionModalEditTitle') : t('sectionModalAddTitle')}
          </DialogTitle>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input type="hidden" name="tab_notation" defaultValue={section?.tab_notation ?? ''} />
          <input type="hidden" name="notes" defaultValue={section?.notes ?? ''} />
          <div className="flex flex-col gap-1">
            <Label htmlFor="section_type">{t('sectionModalType')}</Label>
            {/* `name` makes Radix render a hidden native select, so FormData still carries the type. */}
            <Select name="section_type" defaultValue={section?.section_type ?? 'verse'}>
              <SelectTrigger id="section_type" size="sm" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SONG_SECTION_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {d(`sectionType.${type}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex gap-3">
            <div className="flex flex-1 flex-col gap-1">
              <Label htmlFor="section_number">{t('sectionModalNumber')}</Label>
              <Input
                id="section_number"
                name="section_number"
                type="number"
                min={1}
                defaultValue={section?.section_number ?? ''}
              />
            </div>
            <div className="flex flex-1 flex-col gap-1">
              <Label htmlFor="order_position">{t('sectionModalOrder')}</Label>
              <Input
                id="order_position"
                name="order_position"
                type="number"
                min={0}
                required
                defaultValue={section?.order_position ?? 1}
              />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="chords">{t('sectionModalChords')}</Label>
            <Textarea
              id="chords"
              name="chords"
              className="font-mono"
              defaultValue={section?.chords?.join(' ') ?? ''}
            />
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor="lyrics">{t('sectionModalLyrics')}</Label>
            <Textarea id="lyrics" name="lyrics" defaultValue={section?.lyrics ?? ''} />
          </div>
          <DialogFooter className="mt-2 gap-2 sm:justify-between">
            {section ? (
              <Button
                type="button"
                variant="destructive"
                disabled={isLoading}
                onClick={handleDelete}
              >
                {t('sectionModalDelete')}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" disabled={isLoading} onClick={onClose}>
                {t('cancel')}
              </Button>
              <Button type="submit" disabled={isLoading}>
                {t('save')}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
