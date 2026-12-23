import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import { lineReportBody, manpowerBody } from './schema';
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
export const reportRoutes = new Elysia({ prefix: '/api', tags: ['รายงาน'] })
  .use(authPlugin)
  .get(
    '/settings/app',
    async ({ query, user, status }) => {
      if (!user) return status(401, { message: 'กรุณาเข้าสู่ระบบ' });
      if (!query.key) return status(400, { message: 'key ไม่ถูกต้อง' });
      const fallback = parseFallback(query.fallback);
      if (!fallback.ok) return status(400, { message: 'fallback ไม่ถูกต้อง' });
      return getAppSetting(query.key, fallback.value);
    },
    doc('อ่านค่าที่ตั้งไว้ เช่น ?key=manpower')
  )
  .put(
    '/settings/manpower',
    ({ body, user }) =>
      respond('บันทึกกำลังพลไม่สำเร็จ', () => saveManpowerSettings(user, body ?? {})),
    { body: manpowerBody, ...doc('บันทึกจำนวนกำลังพล') }
  )
  .post(
    '/reports/line-snapshot',
    ({ body, user }) =>
      respond('บันทึกข้อความรายงานไม่สำเร็จ', () => saveLineReport(user, body ?? {})),
    { body: lineReportBody, ...doc('เก็บข้อความรายงาน LINE') }
  );
