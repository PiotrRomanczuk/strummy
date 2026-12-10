'use client';

import { useActionState } from 'react';
import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import { updateSongAction } from '@/app/actions/song-edit';
import type { SongFormState } from '@/schemas/SongFormSchema';
import type { SongLevel } from '@/components/shared/level-label.helpers';
import { parseChordsString } from '../form/fields/SongForm.Fields.Chords';
import { SongFormAside } from '../form/SongForm.Aside';
import { SongFormHeader } from '../form/SongForm.Header';
import { SongFormSections } from '../form/SongForm.Sections';
import { SongFormSpotifyAccelerator } from '../form/spotify/SongForm.SpotifyAccelerator';
import { SongWizardFooter, SongWizardHeader } from '../form/wizard/SongForm.Wizard';
import { wizardStepClass } from '../form/wizard/song-wizard.helpers';
import { useSongWizard } from '../form/wizard/useSongWizard';
import { useSongFormState } from '../form/useSongFormState';
import { useSongFormErrors } from '../form/useSongFormErrors';

const INITIAL: SongFormState = {};
const FORM_ID = 'song-edit-form';

type Song = {
  id: string;
  title: string | null;
  author: string | null;
  level: string | null;
  key: string | null;
  capo_fret: number | null;
  tempo: number | null;
  time_signature: number | null;
  release_year: number | null;
  chords: string | null;
  strumming_pattern: string | null;
  category: string | null;
  youtube_url: string | null;
  spotify_link_url: string | null;
  ultimate_guitar_link: string | null;
  tiktok_short_url: string | null;
  cover_image_url: string | null;
  lyrics_with_chords: string | null;
  tab_notation: string | null;
  notes?: string | null;
};

/** Edit form — the create form's Claude Design sections, prefilled with the song. */
export const SongEditForm = ({ song }: { song: Song }) => {
  const t = useTranslations('Songs');
  const [state, formAction, pending] = useActionState(updateSongAction, INITIAL);
  const errors = useSongFormErrors(state.errors);
  const form = useSongFormState({
    title: song.title ?? '',
    author: song.author ?? '',
    level: (song.level ?? '') as SongLevel | '',
    key: song.key ?? '',
    capoFret: song.capo_fret,
    tempo: song.tempo,
    timeSignature: song.time_signature,
    releaseYear: song.release_year,
    chords: parseChordsString(song.chords ?? ''),
    strumming: song.strumming_pattern ?? '',
    notes: song.notes ?? '',
    lyrics: song.lyrics_with_chords ?? '',
    tabs: song.tab_notation ?? '',
    category: song.category ?? '',
    youtubeUrl: song.youtube_url ?? '',
    spotifyLinkUrl: song.spotify_link_url ?? '',
    ultimateGuitarLink: song.ultimate_guitar_link ?? '',
    tiktokShortUrl: song.tiktok_short_url ?? '',
    coverImageUrl: song.cover_image_url,
  });

  const { step, formRef, jumpTo, nextStep, onCreate } = useSongWizard(state.errors);
  const cancelHref = `/dashboard/songs/${song.id}`;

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
        isEdit
        cancelHref={cancelHref}
      />
      <SongFormHeader
        className="max-md:hidden"
        backHref="/dashboard/songs"
        title={
          <>
            {t('editFormTitleLead')} <em>{t('formTitleNoun')}</em>.
          </>
        }
        cancelHref={cancelHref}
        submitLabel={t('editFormSaveButton')}
        formId={FORM_ID}
        isPending={pending}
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
        <input type="hidden" name="id" value={song.id} />
        <div>
          <SongFormSections
            form={form}
            errors={errors}
            pending={pending}
            songId={song.id}
            checkDuplicates={false}
          />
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
        isEdit
        onCreate={onCreate}
      />
    </div>
  );
};
