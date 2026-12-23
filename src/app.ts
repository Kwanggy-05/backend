import { mkdirSync } from 'node:fs';

import { Elysia } from 'elysia';
import { staticPlugin } from '@elysiajs/static';
import { swagger } from '@elysiajs/swagger';

import { env } from './config/env';
import { authRoutes } from './routes/auth';
import { backupRoutes } from './routes/backup';
import { healthRoutes } from './routes/health';
import { inventoryRoutes } from './modules/inventory/routes';
import { materialRoutes } from './modules/materials/routes';
import { memberRoutes } from './routes/members';
import { notificationRoutes } from './routes/notifications';
import { settingsRoutes } from './routes/settings';
import { ticketRoutes } from './modules/tickets/routes';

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
  .use(settingsRoutes)
  .use(notificationRoutes);
