'use client';

import { useState, useTransition } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import {
  generateLessonSummaryAction,
  saveLessonSummaryAction,
  sendLessonSummaryAction,
  type SummaryActionResult,
} from '@/app/dashboard/lessons/lesson-summary-actions';
import { DesignCard, DesignCardBody, DesignCardHeader } from '@/components/shared/DesignCard';
import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';

import { SHOW_AI_FEATURES } from '@/lib/config/features';

import { formatLessonDate } from '../lesson-format.helpers';
import { summaryErrorKey } from './lesson-summary-error.helpers';
import { DRAFT_FIELD } from './transcript-draft.styles';

type Props = {
  lessonId: string;
  summary: string | null;
  sentAt: string | null;
  canEdit: boolean;
  /** Staff: the lesson took place. Otherwise the card is there only for unsaved text. */
  isHeld?: boolean;
};

const MESSAGE =
  'm-0 whitespace-pre-wrap font-[family-name:var(--serif)] text-[15px] leading-[1.7] text-[var(--ink)]';
const META = 'm-0 text-[12.5px] text-[var(--ink-3)]';

const generateLabelKey = (hasText: boolean) => {
  if (!SHOW_AI_FEATURES) return 'summaryFill';
  return hasText ? 'summaryRegenerate' : 'summaryGenerate';
};

/**
 * "Podsumowanie lekcji": the teacher's message to the student after the
 * lesson. Teacher: write it or fill it in from the lesson (with AI on, let the
 * model draft it), edit, save, e-mail. Student: read only,
 * shown once a summary exists.
 */
export const LessonSummaryCard = ({ lessonId, summary, sentAt, canEdit, isHeld = true }: Props) => {
  const t = useTranslations('Lessons');
  const locale = useLocale();
  const [text, setText] = useState(summary ?? '');
  const [sent, setSent] = useState(sentAt);
  const [error, setError] = useState<string | null>(null);
  const [isTemplate, setIsTemplate] = useState(false);
  // Emptying the field is how a teacher starts over: it must not take the field away.
  const [isEdited, setIsEdited] = useState(false);
  // Saved or sent from here: the card stays to show how that went.
  const [hasActed, setHasActed] = useState(false);
  const [isPending, startTransition] = useTransition();
  // The phone and the desktop layout each mount this card. What was saved or sent in
  // one comes to the other with the page, unless something unsaved is typed here:
  // the old text must not be the one that "Send" mails.
  const [fromPage, setFromPage] = useState({ summary, sentAt });
  if (summary !== fromPage.summary || sentAt !== fromPage.sentAt) {
    setFromPage({ summary, sentAt });
    setSent(sentAt);
    if (text.trim() === (fromPage.summary ?? '').trim()) setText(summary ?? '');
  }
  // The last saved text this field really showed. A newer one that came with the page
  // while something else was typed here (or the field was cleared) was not seen.
  const [seen, setSeen] = useState(summary);
  if (summary && summary !== seen && text.trim() === summary.trim()) setSeen(summary);

  if (!canEdit) {
    if (!summary) return null;
    return (
      <DesignCard testId="lesson-summary-card">
        <DesignCardHeader eyebrow={t('summaryEyebrow')} title={t('summaryTitle')} />
        <DesignCardBody>
          <p className={MESSAGE}>{summary}</p>
        </DesignCardBody>
      </DesignCard>
    );
  }

  const run = (action: () => Promise<SummaryActionResult>, markSent = false) =>
    startTransition(async () => {
      setHasActed(true);
      setError(null);
      // Offline the call itself throws, which would replace the page and lose the text.
      const result = await action().catch(() => null);
      if (!result) return setError(t('summaryErrorGeneric'));
      if (!result.success) return setError(t(summaryErrorKey(result.error)));
      setText(result.summary);
      setIsTemplate(Boolean(result.isTemplate));
      if (markSent && result.sent) setSent(new Date().toISOString());
    });

  const dirty = text.trim() !== (summary ?? '').trim();
  // An answer corrected to "did not take place" must not take typed text away.
  if (!isHeld && !dirty && !isPending && !hasActed) return null;

  const sentLabel = sent
    ? t('summarySentAt', { date: formatLessonDate(sent, locale) })
    : t('summaryNotSent');
  return (
    <DesignCard testId="lesson-summary-card">
      <DesignCardHeader
        eyebrow={t('summaryEyebrow')}
        title={t('summaryTitle')}
        action={text ? <span className={META}>{sentLabel}</span> : undefined}
      />
      <DesignCardBody>
        <div className="flex flex-col gap-3">
          {text || isPending || isEdited || !SHOW_AI_FEATURES ? (
            <textarea
              aria-label={t('summaryTitle')}
              rows={6}
              className={`${DRAFT_FIELD} min-h-[140px] font-[family-name:var(--serif)] text-[15px]`}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setIsEdited(true);
              }}
              placeholder={SHOW_AI_FEATURES ? undefined : t('summaryManualPlaceholder')}
              disabled={isPending}
            />
          ) : (
            <p className={META}>{t('summaryEmpty')}</p>
          )}
          {error && <FormAlert type="error" message={error} />}
          {isTemplate && <p className={META}>{t('summaryTemplateNotice')}</p>}
          <div className="flex flex-wrap items-center gap-2">
            {/* Without AI the text is the teacher's own: filling in never replaces it. */}
            {(SHOW_AI_FEATURES || !text) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isPending}
                onClick={() => run(() => generateLessonSummaryAction(lessonId, seen))}
              >
                {isPending ? t('summaryWorking') : t(generateLabelKey(Boolean(text)))}
              </Button>
            )}
            {text && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={isPending || !dirty}
                  onClick={() => run(() => saveLessonSummaryAction(lessonId, text))}
                >
                  {t('summarySave')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={isPending}
                  onClick={() => run(() => sendLessonSummaryAction(lessonId, text), true)}
                >
                  {sent ? t('summaryResend') : t('summarySend')}
                </Button>
              </>
            )}
          </div>
        </div>
      </DesignCardBody>
    </DesignCard>
  );
};
