'use client';

import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import {
  SONG_LEVELS,
  LEVEL_LABEL_KEYS,
  type SongLevel,
} from '@/components/shared/level-label.helpers';
import { Field } from './Field';
import { SongFormKeySelect } from './SongForm.KeySelect';
import { Input } from '@/components/ui/input';
import { songSegmentClass } from '../song-form.styles';

const COMMON_CATEGORIES = [
  'Rock',
  'Pop',
  'Folk',
  'Blues',
  'Metal',
  'Jazz',
  'Country',
  'Classical',
  'Singer-Songwriter',
];

type Props = {
  title: string;
  author: string;
  /** '' until the teacher picks one: there is no preselected level. */
  level: SongLevel | '';
  keyName: string;
  category: string;
  titleError?: string;
  authorError?: string;
  levelError?: string;
  keyError?: string;
  categoryError?: string;
  /** The duplicate-song warning, rendered at the foot of the section. */
  warning?: ReactNode;
  onTitle: (v: string) => void;
  onAuthor: (v: string) => void;
  onLevel: (v: SongLevel) => void;
  onKey: (v: string) => void;
  onCategory: (v: string) => void;
};

/** Section I · Essentials — Title | Artist, then Difficulty | Key | Category. */
export const SongFormFieldsIdentity = (p: Props) => {
  const t = useTranslations('Songs');

  return (
    <>
      <div className="mb-4 grid gap-4 sm:grid-cols-2">
        <Field label={t('formLabelTitle')} required error={p.titleError} fieldId="title">
          <Input
            id="title"
            className="ui-song-title-input"
            name="title"
            required
            maxLength={200}
            placeholder={t('formTitlePlaceholder')}
            value={p.title}
            onChange={(e) => p.onTitle(e.target.value)}
            aria-invalid={Boolean(p.titleError) || undefined}
            aria-describedby={p.titleError ? 'error-title' : undefined}
          />
        </Field>
        <Field label={t('formLabelArtistAuthor')} required error={p.authorError} fieldId="author">
          <Input
            id="author"
            className="ui-song-author-input"
            name="author"
            required
            maxLength={100}
            placeholder={t('formAuthorPlaceholder')}
            value={p.author}
            onChange={(e) => p.onAuthor(e.target.value)}
            aria-invalid={Boolean(p.authorError) || undefined}
            aria-describedby={p.authorError ? 'error-author' : undefined}
          />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label={t('formLabelDifficulty')} required error={p.levelError} fieldId="level">
          <input type="hidden" name="level" value={p.level} />
          {/* Four levels (the app adds "Starter" to the mockup's three) — a 2×2
              grid keeps every label whole instead of ellipsising them in a row. */}
          <div className="ui-song-level-grid grid grid-cols-2 gap-1.5">
            {SONG_LEVELS.map((l) => (
              <button
                type="button"
                key={l}
                onClick={() => p.onLevel(l)}
                aria-pressed={p.level === l}
                title={t(LEVEL_LABEL_KEYS[l])}
                className={`ui-song-level-btn ${songSegmentClass(p.level === l)}`}
              >
                {t(LEVEL_LABEL_KEYS[l])}
              </button>
            ))}
          </div>
        </Field>
        <Field label={t('formLabelMusicalKey')} error={p.keyError} fieldId="key">
          <SongFormKeySelect value={p.keyName} onChange={p.onKey} hasError={Boolean(p.keyError)} />
        </Field>
        <Field
          label={t('formLabelCategory')}
          hint={t('formCategoryHint')}
          error={p.categoryError}
          fieldId="category"
        >
          <datalist id="song-category-suggestions">
            {COMMON_CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <Input
            id="category"
            name="category"
            list="song-category-suggestions"
            maxLength={50}
            value={p.category}
            placeholder={t('formCategoryPlaceholder')}
            onChange={(e) => p.onCategory(e.target.value)}
            aria-invalid={Boolean(p.categoryError) || undefined}
            aria-describedby={p.categoryError ? 'error-category' : undefined}
          />
        </Field>
      </div>
      {p.warning}
    </>
  );
};
