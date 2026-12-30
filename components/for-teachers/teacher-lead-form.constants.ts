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
