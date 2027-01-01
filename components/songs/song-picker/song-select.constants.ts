/** Message keys (`Songs`) for what <SongSelect /> lists. */
export const SELECT_KIND_KEYS = {
  song: {
    placeholder: 'pickerSearchPlaceholder',
    noMatch: 'pickerNoMatch',
    list: 'pickerListAriaLabel',
  },
  exercise: {
    placeholder: 'pickerExerciseSearchPlaceholder',
    noMatch: 'pickerExerciseNoMatch',
    list: 'pickerExerciseListAriaLabel',
  },
} as const;

export type SongSelectKind = keyof typeof SELECT_KIND_KEYS;
