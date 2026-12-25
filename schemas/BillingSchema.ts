import { z } from 'zod';

/** One row of the teacher's price list, as typed in the form (price in zł text). */
export const LessonPackageInputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1).max(80),
  lessonCount: z.coerce.number().int().min(1).max(100),
  price: z.string().trim().min(1).max(12),
  /** Days from the payment; empty: no limit. Left out: the saved value stays. */
  validDays: z.union([z.literal(''), z.coerce.number().int().min(1).max(1095)]).optional(),
});
export type LessonPackageInput = z.input<typeof LessonPackageInputSchema>;

export const LessonPackageActiveSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean(),
});

/** Longest text of the transfer details; the database holds the same limit. */
export const TRANSFER_INSTRUCTIONS_MAX = 500;

export const BillingSettingsInputSchema = z.object({
  /** ISO date, or empty: lessons do not touch the balance. */
  billingStartOn: z.union([z.literal(''), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
  paymentTermDays: z.coerce.number().int().min(0).max(90),
  /** Price in zł text; empty: not sold on its own. Left out: the saved price stays. */
  firstLessonPrice: z.string().trim().max(12).optional(),
  /** Shown to families with an unpaid package; empty: none. Left out: the saved text stays. */
  transferInstructions: z.string().trim().max(TRANSFER_INSTRUCTIONS_MAX).optional(),
});
export type BillingSettingsInput = z.input<typeof BillingSettingsInputSchema>;

/** The one sale that is not on the price list: the separately paid first lesson. */
export const FIRST_LESSON = 'first_lesson';

/** Sell one package from the teacher's price list, or the first lesson, to a student. */
export const PackagePurchaseCreateSchema = z.object({
  studentId: z.string().uuid(),
  packageId: z.union([z.string().uuid(), z.literal(FIRST_LESSON)]),
});
export type PackagePurchaseCreateInput = z.input<typeof PackagePurchaseCreateSchema>;

/** How the money arrived when the teacher records it by hand. `infakt` is set by the sync only. */
export const MANUAL_PAYMENT_METHODS = ['transfer', 'cash', 'other'] as const;
export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number];

export const PackagePurchasePaidSchema = z.object({
  purchaseId: z.string().uuid(),
  method: z.enum(MANUAL_PAYMENT_METHODS),
});
export type PackagePurchasePaidInput = z.input<typeof PackagePurchasePaidSchema>;

export const PackagePurchaseIdSchema = z.object({ purchaseId: z.string().uuid() });

/** The last day a paid package can be used; empty: no limit. */
export const PackageExpirySchema = z.object({
  purchaseId: z.string().uuid(),
  expiresOn: z.union([z.literal(''), z.string().date()]),
});
export type PackageExpiryInput = z.input<typeof PackageExpirySchema>;

/** A change of a student's balance made by hand; the note says why. */
export const BalanceCorrectionSchema = z.object({
  studentId: z.string().uuid(),
  delta: z.coerce
    .number()
    .int()
    .min(-100)
    .max(100)
    .refine((delta) => delta !== 0),
  note: z.string().trim().min(3).max(200),
});
export type BalanceCorrectionInput = z.input<typeof BalanceCorrectionSchema>;

/** The payer's invoice details, kept in inFakt only (a private person: name and city). */
export const BillingCustomerSchema = z.object({
  studentId: z.string().uuid(),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  city: z.string().trim().min(1).max(80),
});
export type BillingCustomerInput = z.input<typeof BillingCustomerSchema>;
