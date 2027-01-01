'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import ReactMarkdown from 'react-markdown';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ToneBadge } from '@/components/shared/ToneBadge';
import { Star, Copy, Check, AlertTriangle, Braces } from 'lucide-react';
import type { AIGeneration } from '@/types/ai-generation';
import {
  formatRelativeDate,
  getGenerationTone,
  normalizeNewlines,
  readableLines,
} from './ai-generation.helpers';
import { generationTypeLabel } from './ai-generation.i18n';

interface DetailProps {
  generation: AIGeneration | null;
  isOpen: boolean;
  onClose: () => void;
  onToggleStar: (id: string) => void;
  onDelete: (id: string) => void;
  /** A failed star, shown here too: the page's own message is behind the dialog. */
  error?: string;
}

export function AIGenerationHistoryDetail({
  generation,
  isOpen,
  onClose,
  onToggleStar,
  onDelete,
  error,
}: DetailProps) {
  const t = useTranslations('AI');
  const locale = useLocale();
  const [isCopied, setIsCopied] = useState(false);
  const [showParams, setShowParams] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);

  if (!generation) return null;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(generation.output_content);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const meta = [
    { label: t('historyDetailModel'), value: generation.model_id?.split('/').pop() },
    { label: t('historyDetailProvider'), value: generation.provider },
    { label: t('historyDetailAgent'), value: generation.agent_id },
  ].filter((item) => item.value);

  const typeLabel = generationTypeLabel(generation.generation_type, t);

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          setIsConfirming(false);
          onClose();
        }
      }}
    >
      <DialogContent className="flex max-h-[85vh] max-w-2xl flex-col gap-0">
        <DialogHeader className="pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <ToneBadge tone={getGenerationTone(generation.generation_type)}>{typeLabel}</ToneBadge>
            {!generation.is_successful && (
              <ToneBadge tone="danger">{t('historyDetailFailedBadge')}</ToneBadge>
            )}
            <span className="mr-8 ml-auto text-[13px] text-[var(--ink-3)]">
              {formatRelativeDate(generation.created_at, t, locale)}
            </span>
          </div>
          <DialogTitle className="font-serif text-lg font-normal">{typeLabel}</DialogTitle>
          <DialogDescription className="sr-only">
            {t('historyDetailDialogDescription')}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto py-2">
          {generation.error_message && (
            <div className="flex items-start gap-2 rounded-md border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_8%,var(--card))] p-3">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-[var(--danger)]" />
              <p className="text-sm text-[var(--danger)]">{generation.error_message}</p>
            </div>
          )}

          <div className="max-h-[400px] overflow-y-auto rounded-[10px] border border-[var(--rule)] bg-[var(--paper)] p-3.5">
            {generation.output_content ? (
              <div className="prose prose-sm dark:prose-invert max-w-none prose-p:my-1 prose-p:leading-relaxed prose-li:my-0.5 prose-headings:text-sm prose-headings:font-semibold prose-strong:font-semibold">
                <OutputBody content={generation.output_content} />
              </div>
            ) : (
              <span className="text-sm italic text-[var(--ink-3)]">
                {t('historyDetailNoOutputContent')}
              </span>
            )}
          </div>

          {meta.length > 0 && (
            <dl className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-[var(--ink-4)]">
              {meta.map(({ label, value }) => (
                <div key={label} className="flex gap-1.5">
                  <dt>{label}</dt>
                  <dd className="font-mono text-[var(--ink-3)]">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {generation.input_params && Object.keys(generation.input_params).length > 0 && (
            <div>
              <button
                type="button"
                onClick={() => setShowParams(!showParams)}
                className="flex items-center gap-1.5 text-[13px] text-[var(--ink-3)] hover:text-[var(--ink)]"
              >
                <Braces className="size-3.5" />
                {showParams ? t('historyDetailHideInputParams') : t('historyDetailShowInputParams')}
              </button>
              {showParams && (
                <pre className="mt-2 overflow-x-auto rounded-md border border-[var(--rule)] bg-[var(--paper)] p-3 text-xs">
                  {JSON.stringify(generation.input_params, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="text-[13px] text-[var(--danger)]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--rule)] pt-3">
          <Button variant="outline" size="sm" onClick={() => onToggleStar(generation.id)}>
            <Star
              className={`size-4 ${generation.is_starred ? 'fill-[var(--gold)] text-[var(--gold)]' : ''}`}
            />
            {generation.is_starred ? t('historyDetailUnstarButton') : t('historyDetailStarButton')}
          </Button>
          <Button variant="outline" size="sm" onClick={handleCopy}>
            {isCopied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {isCopied ? t('historyDetailCopiedButton') : t('historyDetailCopyButton')}
          </Button>
          <div className="ml-auto flex items-center gap-2">
            {isConfirming ? (
              <>
                <span className="text-[13px] text-[var(--ink-3)]">{t('historyDeleteConfirm')}</span>
                <Button size="sm" variant="destructive" onClick={() => onDelete(generation.id)}>
                  {t('historyDeleteAction')}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setIsConfirming(false)}>
                  {t('conversationDeleteCancel')}
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setIsConfirming(true)}>
                {t('historyDeleteAction')}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A JSON output (the draft from a recording) as its readable lines; anything else as markdown. */
function OutputBody({ content }: { content: string }) {
  const lines = readableLines(content);
  if (!lines) return <ReactMarkdown>{normalizeNewlines(content)}</ReactMarkdown>;
  return (
    <ul>
      {lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  );
}
