'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { addSongRecording } from '@/app/actions/song-recordings';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { RECORDING_KINDS } from '@/schemas/SongRecordingSchema';

type AddError = 'forbidden' | 'invalid_link' | 'duplicate' | 'failed';

const AddRecordingForm = ({ songId, onClose }: { songId: string; onClose: () => void }) => {
  const t = useTranslations('SongRecordings');
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<AddError | null>(null);

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setIsSaving(true);
    setError(null);
    const result = await addSongRecording({
      songId,
      kind: form.get('kind'),
      url: form.get('url'),
    }).catch(() => ({ error: 'failed' as const }));
    if ('error' in result) {
      setError(result.error);
      setIsSaving(false);
      return;
    }
    router.refresh();
    onClose();
  };

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <Label htmlFor="recording-url">{t('urlLabel')}</Label>
        <Input
          id="recording-url"
          name="url"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://youtu.be/…"
          aria-invalid={error === 'invalid_link' || error === 'duplicate'}
          aria-describedby={error ? 'recording-error' : undefined}
          onChange={() => setError(null)}
        />
        {error && (
          <p id="recording-error" role="alert" className="text-sm text-destructive">
            {t(`errors.${error}`)}
          </p>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="recording-kind">{t('kindLabel')}</Label>
        {/* `name` makes Radix render a hidden native select, so FormData carries the kind. */}
        <Select name="kind" defaultValue="full">
          <SelectTrigger id="recording-kind" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RECORDING_KINDS.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {t(`kinds.${kind}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <DialogFooter className="mt-2 gap-2">
        <Button type="button" variant="outline" disabled={isSaving} onClick={onClose}>
          {t('cancel')}
        </Button>
        <Button type="submit" loading={isSaving}>
          {t('save')}
        </Button>
      </DialogFooter>
    </form>
  );
};

/** The button can go while its window is open or has just closed. The focus it had moves to the heading of its card. */
const useFocusWhenGone = (isGone: boolean) => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const card = buttonRef.current?.closest('section');
    if (card) headingRef.current = card.querySelector('h2');
    // Someone already busy elsewhere on the page keeps their focus.
    else if (document.activeElement === document.body) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [isGone]);

  const onCloseAutoFocus = (event: Event) => {
    if (!isGone) return;
    event.preventDefault();
    headingRef.current?.focus({ preventScroll: true });
  };
  return { buttonRef, onCloseAutoFocus };
};

type AddButtonProps = {
  /** Null when there is nothing left to add to: no button, but a window that is open then stays. */
  songId: string | null;
  /** On a page with many songs: named in the dialog and to a screen reader. */
  songTitle?: string;
  /** The one main action of its page. */
  isMain?: boolean;
};

/** "+ Add" with its dialog: one link and what it shows. */
export const SongRecordingAddButton = ({ songId, songTitle, isMain = false }: AddButtonProps) => {
  const t = useTranslations('SongRecordings');
  const [isOpen, setIsOpen] = useState(false);
  // What the dialog adds to stays the song it was opened for: on the recording path the button moves on to the
  // next song when the page refreshes, and the dialog may be open again by then.
  const [target, setTarget] = useState({ songId, songTitle });
  const { buttonRef, onCloseAutoFocus } = useFocusWhenGone(!songId);
  const nameOf = (title?: string) => (title ? t('addNamed', { name: title }) : undefined);
  const openOrClose = (open: boolean) => {
    if (open) setTarget({ songId, songTitle });
    setIsOpen(open);
  };

  return (
    <Dialog open={isOpen} onOpenChange={openOrClose}>
      {songId && (
        <DialogTrigger asChild>
          <Button
            ref={buttonRef}
            type="button"
            variant={isMain ? 'default' : 'secondary'}
            size={isMain ? 'default' : 'sm'}
            aria-label={nameOf(songTitle)}
          >
            + {t('add')}
          </Button>
        </DialogTrigger>
      )}
      <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <DialogHeader className="px-4 sm:px-0">
          <DialogTitle>{nameOf(target.songTitle) ?? t('addTitle')}</DialogTitle>
          <DialogDescription>{t('addHint')}</DialogDescription>
        </DialogHeader>
        {target.songId && (
          <AddRecordingForm songId={target.songId} onClose={() => setIsOpen(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
};
