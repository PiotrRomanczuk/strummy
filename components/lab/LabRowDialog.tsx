'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';

type Props = {
  title: string;
  value: unknown;
  /** Text of the opening link; defaults to the dialog title. */
  trigger?: string;
};

/** The whole row (every field, nested JSON included) behind its row number. */
export function LabRowDialog({ title, value, trigger }: Props) {
  const t = useTranslations('Lab');
  const [isCopied, setIsCopied] = useState(false);
  const json = JSON.stringify(value, null, 2);

  const copy = async () => {
    await navigator.clipboard.writeText(json);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <Dialog onOpenChange={() => setIsCopied(false)}>
      <DialogTrigger
        aria-label={title}
        className="font-mono text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline max-md:inline-flex max-md:min-h-11 max-md:items-center"
      >
        {trigger ?? title}
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] max-w-3xl overflow-hidden sm:max-w-3xl">
        <DialogHeader className="pr-8">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <pre className="max-h-[60vh] overflow-auto rounded-md bg-muted p-3 text-xs leading-relaxed text-foreground dark:bg-muted/50">
          {json}
        </pre>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {isCopied ? t('copied') : t('copy')}
          </Button>
          <DialogClose asChild>
            <Button type="button" variant="ghost" size="sm">
              {t('close')}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
