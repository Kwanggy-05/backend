import { mkdirSync } from 'node:fs';

import { Elysia } from 'elysia';
import { staticPlugin } from '@elysiajs/static';
import { swagger } from '@elysiajs/swagger';

import { env } from './config/env';
import { authPlugin } from './shared/auth-guard';
import { INVALID_INPUT, userMessage } from './shared/errors';
import { assetRoutes } from './modules/assets/routes';
import { auditLogRoutes } from './modules/audit-logs/routes';
import { authRoutes } from './modules/auth/routes';
import { backupRoutes } from './modules/backup/routes';
import { healthRoutes } from './modules/health/routes';
import { inventoryRoutes } from './modules/inventory/routes';
import { masterDataRoutes } from './modules/master-data/routes';
import { materialRoutes } from './modules/materials/routes';
import { memberRoutes } from './modules/members/routes';
import { notificationRoutes } from './modules/notifications/routes';
import { pmPlanRoutes } from './modules/pm-plans/routes';
import { reportRoutes } from './modules/reports/routes';
import { ticketRoutes } from './modules/tickets/routes';
import { cancelRequestRoutes } from './modules/tickets/cancel-requests.routes';
import { intelligenceRoutes } from './routes/intelligence';

const API_NOTES = `
ทุก API ต้อง login ก่อน (cookie \`mc_session\`) ยกเว้น login และ NAS

- **อ่านข้อมูล (GET):** ถ้าไม่ได้ login ตอบ 401
- **บันทึกข้อมูล:** ตอบ 200 เสมอ ให้ดูที่ \`ok\` ถ้าเป็น false ข้อความอยู่ใน \`error\`
`;

mkdirSync(env.uploadRoot, { recursive: true });

// Photos and signatures. The browser sends the session cookie with every picture on the page.
const uploadRoutes = new Elysia()
  .use(authPlugin)
  .onBeforeHandle(({ user, status }) => {
    if (!user) return status(401, { message: 'กรุณาเข้าสู่ระบบ' });
  })
  .use(
    staticPlugin({
      assets: env.uploadRoot,
      prefix: '/uploads',
      alwaysStatic: false,
      directive: 'private',
    })
  );

export const app = new Elysia()
  .onError(({ code, error, status }) => {
    if (code === 'NOT_FOUND') return status(404, { message: 'ไม่พบข้อมูลที่เรียก' });
    if (code === 'PARSE') return status(400, { message: INVALID_INPUT });
    // The frontend shows { ok: false, error } next to the form that was sent.
    if (code === 'VALIDATION') return status(200, { ok: false, error: INVALID_INPUT });
    const message = userMessage(error);
    if (message) return status(400, { message });
    console.error(error);
    return status(500, { message: 'เกิดข้อผิดพลาดในระบบ' });
  })
  .use(
    swagger({
      path: '/docs',
      documentation: {
        info: {
          title: 'Maintenance Control API',
          version: '1.0.0',
          description: API_NOTES,
        },
      },
    })
  )
  .get('/', ({ redirect }) => redirect('/docs'), { detail: { hide: true } })
  .use(uploadRoutes)
  .use(healthRoutes)
  .use(authRoutes)
  .use(backupRoutes)
  .use(ticketRoutes)
  .use(cancelRequestRoutes)
  .use(memberRoutes)
  .use(materialRoutes)
  .use(inventoryRoutes)
  .use(masterDataRoutes)
  .use(assetRoutes)
  .use(pmPlanRoutes)
  .use(reportRoutes)
  .use(auditLogRoutes)
  .use(intelligenceRoutes)
  .use(notificationRoutes);
