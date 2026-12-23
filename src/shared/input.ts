import { AppError } from './errors';

/** Trimmed text; anything missing becomes ''. */
export const text = (value: unknown) => String(value ?? '').trim();

/** Trimmed text, or null when empty. */
export const textOrNull = (value: unknown) => text(value) || null;

/** An id chosen in a form. */
export function requiredId(value: unknown, message: string) {
  const raw = text(value);
  const id = Number(raw);
  if (!raw || !Number.isInteger(id)) throw new AppError(message);
  return id;
}

/** An id that may be left empty. */
export function optionalId(value: unknown, message: string) {
  return text(value) ? requiredId(value, message) : null;
}

/** An amount of money, zero or more. Left out means zero. */
export function amount(value: unknown, message: string) {
  const number = Number(value ?? 0);
  if (!Number.isFinite(number) || number < 0) throw new AppError(message);
  return number;
}

/** A whole number of at least 1; decimals are cut off. */
export function positiveInteger(value: unknown, message: string) {
  const number = Math.floor(Number(value));
  if (!Number.isFinite(number) || number <= 0) throw new AppError(message);
  return number;
}
