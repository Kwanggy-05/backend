import { mkdirSync } from 'node:fs';

import { Elysia } from 'elysia';
import { staticPlugin } from '@elysiajs/static';
import { swagger } from '@elysiajs/swagger';

import { env, uploadRoot } from './env';
import { authRoutes } from './routes/auth';
import { backupRoutes } from './routes/backup';
import { healthRoutes } from './routes/health';
import { inventoryRoutes } from './routes/inventory';
import { materialRoutes } from './routes/materials';
import { memberRoutes } from './routes/members';
import { notificationRoutes } from './routes/notifications';
import { settingsRoutes } from './routes/settings';
import { ticketRoutes } from './routes/tickets';

mkdirSync(uploadRoot, { recursive: true });

export const app = new Elysia()
  .use(
    swagger({
      path: '/docs',
      documentation: {
        info: {
          title: 'Maintenance Control API',
          version: '1.0.0',
        },
      },
    }),
  )
  .get('/', ({ redirect }) => redirect('/docs'))
  .use(staticPlugin({ assets: uploadRoot, prefix: '/uploads', alwaysStatic: false }))
  .use(healthRoutes)
  .use(authRoutes)
  .use(backupRoutes)
  .use(ticketRoutes)
  .use(memberRoutes)
  .use(materialRoutes)
  .use(inventoryRoutes)
  .use(settingsRoutes)
  .use(notificationRoutes);

if (import.meta.main) {
  app.listen(env.PORT);
  console.log(`Backend listening on http://localhost:${env.PORT}`);
}
