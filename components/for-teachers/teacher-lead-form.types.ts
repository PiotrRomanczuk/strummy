import type { StudentCount, TeachingContext } from '@/schemas/TeacherLeadSchema';

export type LeadFieldValues = {
  fullName: string;
  email: string;
  phone: string;
  teachingContext?: TeachingContext;
  studentCount?: StudentCount;
  biggestPain: string;
  wantsContact: boolean;
  website: string;
};

export type SetLeadField = <K extends keyof LeadFieldValues>(
  key: K,
  value: LeadFieldValues[K]
) => void;
