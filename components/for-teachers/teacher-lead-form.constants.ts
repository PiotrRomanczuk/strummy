/** `false` takes the sample studio link off the page and the success screen. */
export const FOR_TEACHERS_DEMO_OFFERED: boolean = true;

/** Sign-in with the sample studio offered. */
export const DEMO_HREF = '/sign-in?demo=true';

/** The number behind "Wolisz zadzwonić?". Empty: the owner has not given one, so no line. */
export const FOR_TEACHERS_PHONE: string = '';

/** Fields that can carry a message under them, in the order they appear. */
export const VALIDATED_FIELDS = [
  'fullName',
  'email',
  'phone',
  'preferredTime',
  'biggestPain',
] as const;
export type ValidatedField = (typeof VALIDATED_FIELDS)[number];

/** Message keys of `ForTeachers.*`, one per invalid field. */
export type LeadFieldErrors = Partial<Record<ValidatedField, string>>;

export const FIELD_IDS: Record<ValidatedField, string> = {
  fullName: 'lead-name',
  email: 'lead-email',
  phone: 'lead-phone',
  preferredTime: 'lead-time',
  biggestPain: 'lead-pain',
};
