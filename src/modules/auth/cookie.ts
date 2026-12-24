// Each instance can use its own cookie name so two instances on the same host
// (cookies are shared across ports) don't overwrite each other's session.
export const SESSION_COOKIE = process.env.SESSION_COOKIE?.trim() || 'mc_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

export function parseCookie(header: string | null, name: string): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    const key = (eq >= 0 ? trimmed.slice(0, eq) : trimmed).trim();
    if (key !== name) continue;
    const raw = eq >= 0 ? trimmed.slice(eq + 1).trim() : '';
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return null;
}

export const sessionToken = (request: Request) =>
  parseCookie(request.headers.get('cookie'), SESSION_COOKIE);
