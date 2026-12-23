import { mkdirSync } from 'node:fs';

import { Elysia } from 'elysia';
import { staticPlugin } from '@elysiajs/static';
import { swagger } from '@elysiajs/swagger';

import { env } from './config/env';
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
import { intelligenceRoutes } from './routes/intelligence';

mkdirSync(env.uploadRoot, { recursive: true });

export const app = new Elysia()
  .onError(({ code, error, status }) => {
    if (code === 'NOT_FOUND') return status(404, { message: 'ไม่พบข้อมูลที่เรียก' });
    if (code === 'PARSE') return status(400, { message: 'ข้อมูลไม่ถูกต้อง' });
    console.error(error);
    return status(500, { message: 'เกิดข้อผิดพลาดในระบบ' });
  })
  .use(
    swagger({
      path: '/docs',
      documentation: { info: { title: 'Maintenance Control API', version: '1.0.0' } },
    })
  )
  .get('/', ({ redirect }) => redirect('/docs'))
  .use(staticPlugin({ assets: env.uploadRoot, prefix: '/uploads', alwaysStatic: false }))
  .use(healthRoutes)
  .use(authRoutes)
  .use(backupRoutes)
  .use(ticketRoutes)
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
