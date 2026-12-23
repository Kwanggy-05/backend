import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import { getIntelligenceData } from '../services/intelligence';

export const intelligenceRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/intelligence', async ({ user, status }) =>
    user ? getIntelligenceData() : status(401, { message: 'Unauthenticated' })
  );
