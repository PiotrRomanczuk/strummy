'use client';

import { useTranslations } from 'next-intl';

import { Field } from './fields/Field';
import { SongFormCoverUpload } from './fields/SongForm.CoverUpload';
import { SongFormDuplicateWarning } from './SongForm.DuplicateWarning';
import { SongFormFieldsChords } from './fields/SongForm.Fields.Chords';
import { SongFormFieldsDetails } from './fields/SongForm.Fields.Details';
import { SongFormFieldsExternal } from './fields/SongForm.Fields.External';
import { SongFormFieldsIdentity } from './fields/SongForm.Fields.Identity';
import { SongFormFieldsLyrics } from './fields/SongForm.Fields.Lyrics';
import { SongFormFieldsTabs } from './fields/SongForm.Fields.Tabs';
import { SongFormSection } from './SongForm.Section';
import { SongFormFieldsNotes } from './fields/SongForm.Fields.Notes';
import { SongFormFieldsStrumming } from './fields/SongForm.Fields.Strumming';
import { SongFormUltimateGuitarImport } from './ultimate-guitar/SongForm.UltimateGuitarImport';
import { wizardStepClass } from './wizard/song-wizard.helpers';
import type { SongFormState } from './useSongFormState';

type Errors = Partial<Record<string, string | undefined>>;

type Props = {
  form: SongFormState;
  errors?: Errors;
  pending: boolean;
  /** Edit flow: lets the cover upload overwrite this song's object. */
  songId?: string;
  /** The duplicate check only makes sense when adding a song. */
  checkDuplicates?: boolean;
};

/** The four Claude Design sections of the song form, shared by create and edit. */
export const SongFormSections = ({
  form,
  errors = {},
  pending,
  songId,
  checkDuplicates = true,
}: Props) => {
  const t = useTranslations('Songs');
  const { values: v, set, counts } = form;

  return (
    <div className="rounded-xl border border-border bg-card p-5 max-md:border-0 max-md:bg-transparent max-md:p-0">
      <input type="hidden" name="cover_image_url" value={v.coverImageUrl ?? ''} />
      <input type="hidden" name="chords" value={v.chords.join(', ')} />
      <input type="hidden" name="strumming_pattern" value={v.strumming} />

      <div className={wizardStepClass(1)} data-wizard-step="1">
        <SongFormSection id="essentials" populated={counts.essentials}>
          <SongFormFieldsIdentity
            title={v.title}
            author={v.author}
            level={v.level}
            keyName={v.key}
            category={v.category}
            titleError={errors.title}
            authorError={errors.author}
            levelError={errors.level}
            keyError={errors.key}
            categoryError={errors.category}
            warning={
              checkDuplicates ? (
                <SongFormDuplicateWarning title={v.title} author={v.author} />
              ) : null
            }
            onTitle={set.setTitle}
            onAuthor={set.setAuthor}
            onLevel={set.setLevel}
            onKey={set.setKey}
            onCategory={set.setCategory}
          />
        </SongFormSection>
      </div>

      <div className={wizardStepClass(2)} data-wizard-step="2">
        <SongFormSection id="resources" populated={counts.resources}>
          <SongFormFieldsExternal
            youtubeUrl={v.youtubeUrl}
            spotifyLinkUrl={v.spotifyLinkUrl}
            ultimateGuitarLink={v.ultimateGuitarLink}
            tiktokShortUrl={v.tiktokShortUrl}
            errors={errors}
            onYoutubeUrl={set.setYoutubeUrl}
            onSpotifyLinkUrl={set.setSpotifyLinkUrl}
            onUltimateGuitarLink={set.setUltimateGuitarLink}
            onTiktokShortUrl={set.setTiktokShortUrl}
          />
        </SongFormSection>
      </div>

      <div className={wizardStepClass(3)} data-wizard-step="3">
        <SongFormSection id="musical" populated={counts.musical}>
          <SongFormFieldsDetails
            capoFret={v.capoFret}
            tempo={v.tempo}
            timeSignature={v.timeSignature}
            releaseYear={v.releaseYear}
            errors={errors}
            onCapoFret={set.setCapoFret}
            onTempo={set.setTempo}
            onTimeSignature={set.setTimeSignature}
            onReleaseYear={set.setReleaseYear}
          />
          <div className="grid gap-4">
            <Field
              label={t('formStrummingLabel')}
              hint={t('formStrummingHint')}
              error={errors.strumming_pattern}
            >
              <SongFormFieldsStrumming value={v.strumming} onChange={set.setStrumming} />
            </Field>
            <Field label={t('formChordsLabel')} hint={t('formChordsHint')} error={errors.chords}>
              <SongFormFieldsChords chords={v.chords} onChange={set.setChords} />
            </Field>
          </div>
        </SongFormSection>
      </div>

      <div className={wizardStepClass(4)} data-wizard-step="4">
        <SongFormSection id="content" populated={counts.content}>
          <SongFormUltimateGuitarImport onApply={form.applyUltimateGuitar} />
          <div className="mb-4">
            <SongFormFieldsLyrics
              value={v.lyrics}
              onChange={set.setLyrics}
              error={errors.lyrics_with_chords}
            />
          </div>
          <div className="mb-4 grid gap-4 md:grid-cols-2">
            <SongFormFieldsTabs value={v.tabs} onChange={set.setTabs} error={errors.tab_notation} />
            <SongFormFieldsNotes
              notes={v.notes}
              notesError={errors.notes}
              pending={pending}
              songData={{
                title: v.title,
                author: v.author,
                level: v.level || undefined,
                key: v.key,
                chords: v.chords.join(', '),
                tempo: v.tempo,
                capo_fret: v.capoFret,
                strumming_pattern: v.strumming,
              }}
              onNotes={set.setNotes}
            />
          </div>
          <Field label={t('formLabelImages')} error={errors.cover_image_url}>
            <SongFormCoverUpload
              value={v.coverImageUrl}
              onChange={set.setCoverImageUrl}
              songId={songId}
            />
          </Field>
        </SongFormSection>
      </div>
    </div>
  );
};
