export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/** A problem the user can understand and act on. Its message is shown to them as is. */
export class AppError extends Error {
  override name = 'AppError';
}

export const INVALID_INPUT = 'ข้อมูลไม่ถูกต้อง';

/** PostgreSQL error codes that mean "this value does not fit", so the sender can fix it. */
const VALUE_PROBLEMS: Record<string, string> = {
  '22001': 'ข้อความที่กรอกยาวเกินไป',
  '22003': 'ตัวเลขที่กรอกมากเกินไป',
  '22007': 'วันที่ไม่ถูกต้อง',
  '22008': 'วันที่ไม่ถูกต้อง',
  '22021': INVALID_INPUT, // a NUL character
  '22P02': INVALID_INPUT, // text where a number belongs
  '22P05': INVALID_INPUT, // a NUL character inside JSON
};

/** What to tell the user when the cause is something they sent, or null when it is our fault. */
export function userMessage(err: unknown): string | null {
  if (err instanceof AppError) return err.message;
  return VALUE_PROBLEMS[(err as { code?: string } | null)?.code ?? ''] ?? null;
}

/**
 * The text to show for a failed action. When the fault is on our side its details go to the
 * log, and the user gets the general message instead.
 */
export function errText(err: unknown, fallback: string) {
  const message = userMessage(err);
  if (message) return message;
  console.error(fallback, err);
  return fallback;
}

/**
 * Runs an action and turns its outcome into the answer the frontend expects:
 * { ok: true, ...result } or { ok: false, error }. The HTTP status is 200 either way.
 */
export async function respond<T extends object>(
  fallback: string,
  work: () => Promise<T | void>
): Promise<ActionResult<T>> {
  try {
    return { ok: true, ...((await work()) as T) };
  } catch (err) {
    return { ok: false, error: errText(err, fallback) };
  }
}
