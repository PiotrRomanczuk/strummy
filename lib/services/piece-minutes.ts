import { SHOW_ASSIGNMENT_EXTRAS } from '@/lib/config/features';

const DEFAULT_PIECE_MINUTES = 10;

/** A target the teacher can neither see nor change (SHOW_ASSIGNMENT_EXTRAS off) does not count. */
export function pieceMinutes(dailyTarget: number | null): number {
  return (SHOW_ASSIGNMENT_EXTRAS ? dailyTarget : null) ?? DEFAULT_PIECE_MINUTES;
}
