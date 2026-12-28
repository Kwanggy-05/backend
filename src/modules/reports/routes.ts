import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { respond } from '../../shared/errors';
import { doc } from '../../shared/schema';
import { lineReportBody, manpowerBody } from './schema';
import { getAppSetting, saveLineReport, saveManpowerSettings } from './service';
import * as reports from './ticket-reports.service';

const UNAUTHENTICATED = { message: 'กรุณาเข้าสู่ระบบ' };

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
  .get(
    '/reports/overview',
    async ({ user, status }) => (user ? reports.getOverviewReport() : status(401, UNAUTHENTICATED)),
    doc('ใบงานทั้งหมด พร้อมสรุป SLA')
  )
  .get(
    '/reports/tv',
    async ({ user, status }) => (user ? reports.getTvReport() : status(401, UNAUTHENTICATED)),
    doc('ข้อมูลหน้าจอ TV')
  )
  .get(
    '/reports/realtime',
    async ({ query, user, status }) =>
      user ? reports.getRealtimeReport(query) : status(401, UNAUTHENTICATED),
    doc('ตัวเลขสดและข้อความ LINE: ?month=2026-12&section=all|maint|asrs&techCount=&asrsCount=')
  )
  .get(
    '/reports/jobs',
    async ({ query, user, status }) =>
      user ? reports.getJobReport(query) : status(401, UNAUTHENTICATED),
    doc('ใบงานตามตัวกรอง พร้อมตัวเลขสรุป: ?period=all|monthly|range&month=&from=&to=&section=&status=&category=')
  )
  .get(
    '/reports/monthly-summary',
    async ({ query, user, status }) =>
      user ? reports.getMonthlySummary(query) : status(401, UNAUTHENTICATED),
    doc('สรุปประจำเดือน: ?month=2026-12&section=')
  )
  .get(
    '/reports/dashboard',
    async ({ query, user, status }) =>
      user ? reports.getExecutiveDashboard(query) : status(401, UNAUTHENTICATED),
    doc('Dashboard ผู้บริหาร: ?month=2026-12&section=&techCount=&asrsCount=')
  )
  .get(
    '/reports/history',
    async ({ query, user, status }) =>
      user ? reports.getHistoryReport(query) : status(401, UNAUTHENTICATED),
    doc('ประวัติการซ่อมและค่าใช้จ่าย: ?search=&category=&range=all|day|month|year')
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
