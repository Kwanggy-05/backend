import type { ClientInfo } from './audit';

/** The sender's address as reported by the frontend's proxy. */
export function clientInfo(request: Request): ClientInfo {
  const { headers } = request;
  return {
    ip: headers.get('x-forwarded-for')?.split(',')[0]?.trim() || headers.get('x-real-ip') || null,
    userAgent: headers.get('user-agent'),
  };
}
