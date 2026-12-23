import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { getAppSetting, saveLineReport, saveManpowerSettings } from './service';

/** Reads the optional default that the frontend sends as JSON text. */
function parseFallback(value: string | undefined): { ok: true; value: unknown } | { ok: false } {
  if (!value) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(value) };
  } catch {
    return { ok: false };
  }
}

// Read handlers must be async; see modules/tickets/routes.ts.
export const reportRoutes = new Elysia({ prefix: '/api' })
  .use(authPlugin)
  .get('/settings/app', async ({ query, user, status }) => {
    if (!user) return status(401, { message: 'กรุณาเข้าสู่ระบบ' });
    if (!query.key) return status(400, { message: 'key ไม่ถูกต้อง' });
    const fallback = parseFallback(query.fallback);
    if (!fallback.ok) return status(400, { message: 'fallback ไม่ถูกต้อง' });
    return getAppSetting(query.key, fallback.value);
  })
  .put('/settings/manpower', ({ body, user }) =>
    respond('บันทึกกำลังพลไม่สำเร็จ', () => saveManpowerSettings(user, (body as object | null) ?? {}))
  )
  .post('/reports/line-snapshot', ({ body, user }) =>
    respond('บันทึกข้อความรายงานไม่สำเร็จ', () => saveLineReport(user, (body as object | null) ?? {}))
  );
