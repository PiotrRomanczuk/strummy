'use client';

import { useActionState, useRef } from 'react';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import { createSongAction } from '@/app/actions/song-form';
import type { SongFormState as ActionState } from '@/schemas/SongFormSchema';

import { SongFormAside } from './SongForm.Aside';
import { SongFormHeader } from './SongForm.Header';
import { SongFormSections } from './SongForm.Sections';
import { SongFormSpotifyAccelerator } from './spotify/SongForm.SpotifyAccelerator';
import { SongWizardFooter, SongWizardHeader } from './wizard/SongForm.Wizard';
import { wizardStepClass } from './wizard/song-wizard.helpers';
import { useSongWizard } from './wizard/useSongWizard';
import { useSongFormState } from './useSongFormState';
import { useSongFormErrors } from './useSongFormErrors';

const INITIAL_STATE: ActionState = {};
const FORM_ID = 'song-form';

/** Claude Design Song Form A — "Add a *song*." */
export const SongForm = () => {
  const t = useTranslations('Songs');
  const [state, formAction, pending] = useActionState(createSongAction, INITIAL_STATE);
  const form = useSongFormState();
  const errors = useSongFormErrors(state.errors);
  const isDraftRef = useRef<HTMLInputElement>(null);
  const setDraft = (isDraft: boolean) => {
    if (isDraftRef.current) isDraftRef.current.value = String(isDraft);
  };
  const { step, formRef, jumpTo, nextStep, onDraft, onCreate } = useSongWizard(
    state.errors,
    setDraft
  );

  return (
    <div
      className="ui-song-wizard group/wiz min-h-full bg-[var(--ivory)] px-5 pt-1 pb-[120px] text-[var(--ink)] md:px-10 md:pt-7"
      data-step={step}
    >
      <SongWizardHeader
        step={step}
        onStep={jumpTo}
        formId={FORM_ID}
        isPending={pending}
        cancelHref="/dashboard/songs"
        onDraft={onDraft}
      />
      <SongFormHeader
        className="max-md:hidden"
        backHref="/dashboard/songs"
        title={
          <>
            {t('formTitleLead')} <em>{t('formTitleNoun')}</em>.
          </>
        }
        cancelHref="/dashboard/songs"
        submitLabel={t('formCreateSongButton')}
        formId={FORM_ID}
        isPending={pending}
        onDraft={() => setDraft(true)}
        onSubmit={() => setDraft(false)}
      />

      <div className={wizardStepClass(1)} data-wizard-step="1">
        <SongFormSpotifyAccelerator onAutoFill={form.applySpotify} />
      </div>

      <form
        id={FORM_ID}
        ref={formRef}
        action={formAction}
        className="items-start gap-5 md:grid md:grid-cols-[minmax(0,1fr)_300px]"
      >
        <input type="hidden" name="is_draft" ref={isDraftRef} defaultValue="false" />
        <div>
          <SongFormSections form={form} errors={errors} pending={pending} />
          {errors._form && (
            <div className="mt-3">
              <FormAlert message={errors._form} />
            </div>
          )}
        </div>
        <SongFormAside form={form} />
      </form>
      <SongWizardFooter
        step={step}
        onStep={nextStep}
        formId={FORM_ID}
        isPending={pending}
        onCreate={onCreate}
      />
    </div>
  );
};
