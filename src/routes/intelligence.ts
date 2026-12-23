import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import { doc } from '../shared/schema';
import { getIntelligenceData } from '../services/intelligence';

export const intelligenceRoutes = new Elysia({ tags: ['รายงาน'] })
  .use(authPlugin)
  .get(
    '/api/intelligence',
    async ({ user, status }) =>
      user ? getIntelligenceData() : status(401, { message: 'Unauthenticated' }),
    doc('วิเคราะห์การเสียของเครื่องจักร')
  );
