export type ActionResult<T extends object = object> = ({ ok: true } & T) | { ok: false; error: string };

/** A problem the user can understand and act on. Its message is shown to them as is. */
export class AppError extends Error {
  override name = 'AppError';
}

/**
 * The text to show for a failed action. Anything that is not an AppError is a fault on our
 * side: its details go to the log, and the user gets the general message instead.
 */
export function errText(err: unknown, fallback: string) {
  if (err instanceof AppError) return err.message;
  console.error(fallback, err);
  return fallback;
}
