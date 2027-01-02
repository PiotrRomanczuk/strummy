'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Loader2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import FormAlert from '@/components/shared/FormAlert';
import { FOCUS } from './sections/for-teachers-page.styles';
import { TeacherLeadFields } from './TeacherLeadForm.Fields';
import { TeacherLeadSuccess } from './TeacherLeadForm.Success';
import { useTeacherLeadForm } from './useTeacherLeadForm';

export const TeacherLeadForm = () => {
  const t = useTranslations('ForTeachers');
  const form = useTeacherLeadForm();

  if (form.done) return <TeacherLeadSuccess />;

  const idle = form.serverError ? t('form.retry') : t('form.submit');

  return (
    <form onSubmit={form.handleSubmit} noValidate className="relative space-y-4">
      <div>
        <h2 className="font-[family-name:var(--serif)] text-[22px] leading-tight font-normal">
          {t('form.heading')}
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--ink-3)]">{t('form.lede')}</p>
      </div>

      <TeacherLeadFields
        values={form.values}
        errors={form.errors}
        disabled={form.submitting}
        onChange={form.setField}
        onBlur={form.validateField}
      />

      {form.serverError && <FormAlert type="error" message={t(form.serverError)} />}

      <Button
        type="submit"
        data-testid="lead-submit"
        disabled={form.submitting}
        className="h-12 w-full bg-[var(--ink)] text-[14.5px] font-medium text-[var(--paper)] hover:bg-[var(--ink-2)]"
      >
        {form.submitting && <Loader2 className="animate-spin" aria-hidden />}
        {form.submitting ? t('form.submitting') : idle}
      </Button>

      <p className="text-[13px] leading-relaxed text-[var(--ink-3)]">
        {t.rich('form.privacy', {
          beta: (chunks) => (
            <Link
              href="/beta"
              className={`rounded-sm text-[var(--gold-ink)] underline underline-offset-2 ${FOCUS}`}
            >
              {chunks}
            </Link>
          ),
        })}
      </p>
    </form>
  );
};
