import * as z from 'zod';

import { Constants } from '@/types/database.types';

/**
 * Ceiling for `songs.lyrics_with_chords`.
 *
 * The column is `text`, so this is an application bound, not a storage one. It
 * was 20,000 — comfortable for chord-over-lyric sheets (the longest in
 * production is ~4,200 characters) but not for a full ASCII tab, where six
 * string lines per system multiply the character count several times over.
 * Once the Ultimate Guitar importer could land such a tab in one action, the
 * old limit rejected legitimate content at save time, after the user had
 * already applied it.
 *
 * 100,000 fits a full transcription while still bounding a runaway paste.
 * Nothing downstream is length-sensitive: `search_vector` is generated from
 * title and author only, so lyrics never reach a tsvector.
 *
 * Keep the form textareas' `maxLength` pointed at this constant — a UI cap
 * that disagrees with the schema means content that types fine and fails to
 * save.
 */
export const LYRICS_MAX_LENGTH = 100_000;

/** Beats per minute the database takes for a song (`songs_tempo_check`). */
export const TEMPO_MIN = 20;
export const TEMPO_MAX = 300;

// Common enums used across the application
// Mirrors the `difficulty_level` Postgres enum, lowest to highest.
export const DifficultyLevelEnum = z.enum(['starter', 'beginner', 'intermediate', 'advanced']);

/** Every key the database can hold, flats included: a song imported in Bb has to survive an edit. */
export const MusicKeyEnum = z.enum(Constants.public.Enums.music_key);

export const FileTypeEnum = z.enum(['audio', 'video', 'pdf', 'image', 'document']);

// Common validation patterns
export const UUIDPattern = z.string().uuid();
export const EmailPattern = z.string().email();
export const URLPattern = z.string().url();
export const DatePattern = z.string().datetime();
export const TimePattern = z.string().regex(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/);

// Common field schemas
export const IdField = z.string().uuid().optional();
export const EmailField = z.string().email('Valid email is required');
export const PasswordField = z.string().min(8, 'Password must be at least 8 characters');
export const NameField = z.string().min(1, 'Name is required').max(100, 'Name too long');
export const DescriptionField = z.string().max(1000, 'Description too long').optional();
export const URLField = z
  .union([z.string().url('Valid URL is required'), z.literal('')])
  .nullable()
  .optional()
  .transform((e) => (e === '' ? null : e));
export const DateField = z.date().optional();
export const DateTimeField = z.string().datetime().optional();

// Pagination schema
export const PaginationSchema = z.object({
  page: z.number().int().positive().default(1),
  limit: z.number().int().positive().max(100).default(20),
  offset: z.number().int().nonnegative().optional(),
});

// Sort schema
export const SortSchema = z.object({
  field: z.string(),
  direction: z.enum(['asc', 'desc']).default('desc'),
});

// Search schema
export const SearchSchema = z.object({
  query: z.string().min(1, 'Search query is required'),
  fields: z.array(z.string()).optional(),
});

// Filter schema
export const FilterSchema = z.object({
  field: z.string(),
  operator: z.enum(['eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'like', 'in', 'not_in']),
  value: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]),
});

// Date range schema
export const DateRangeSchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

// File upload schema
export const FileUploadSchema = z.object({
  name: z.string().min(1, 'File name is required'),
  type: FileTypeEnum,
  size: z.number().positive('File size must be positive'),
  url: URLField,
});

// Error response schema
export const ErrorResponseSchema = z.object({
  error: z.string(),
  message: z.string().optional(),
  code: z.string().optional(),
  details: z.record(z.string(), z.string()).optional(), // field: error message
});

// Success response schema
export const SuccessResponseSchema = z.object({
  success: z.boolean(),
  message: z.string().optional(),
  data: z.unknown().optional(), // Generic data - use z.unknown() for type safety
});

// API response wrapper
export const APIResponseSchema = z.object({
  data: z.unknown().optional(), // Generic response data
  error: z.string().optional(),
  message: z.string().optional(),
  status: z.number().optional(),
});

// Validation helper functions
export const validateUUID = (value: string): boolean => {
  try {
    UUIDPattern.parse(value);
    return true;
  } catch {
    return false;
  }
};

export const validateEmail = (value: string): boolean => {
  try {
    EmailPattern.parse(value);
    return true;
  } catch {
    return false;
  }
};

export const validateURL = (value: string): boolean => {
  try {
    URLPattern.parse(value);
    return true;
  } catch {
    return false;
  }
};

export const validateDate = (value: string): boolean => {
  try {
    DatePattern.parse(value);
    return true;
  } catch {
    return false;
  }
};

// Date utilities
export const formatDate = (date: Date): string => {
  return date.toISOString();
};

export const parseDate = (dateString: string): Date => {
  return new Date(dateString);
};

export const isValidDate = (date: unknown): date is Date => {
  return date instanceof Date && !isNaN(date.getTime());
};

// String utilities
export const sanitizeString = (str: string): string => {
  return str.trim().replace(/\s+/g, ' ');
};

export const truncateString = (str: string, maxLength: number): string => {
  if (str.length <= maxLength) return str;
  return str.substring(0, maxLength) + '...';
};

// Types
export type DifficultyLevel = z.infer<typeof DifficultyLevelEnum>;
export type MusicKey = z.infer<typeof MusicKeyEnum>;
export type FileType = z.infer<typeof FileTypeEnum>;
export type Pagination = z.infer<typeof PaginationSchema>;
export type Sort = z.infer<typeof SortSchema>;
export type Search = z.infer<typeof SearchSchema>;
export type Filter = z.infer<typeof FilterSchema>;
export type DateRange = z.infer<typeof DateRangeSchema>;
export type FileUpload = z.infer<typeof FileUploadSchema>;
export type ErrorResponse = z.infer<typeof ErrorResponseSchema>;
export type SuccessResponse = z.infer<typeof SuccessResponseSchema>;
export type APIResponse = z.infer<typeof APIResponseSchema>;
