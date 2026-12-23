import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import {
  createAsset,
  createMasterData,
  createPmPlan,
  generateDuePmTickets,
  getAppSetting,
  getAssetsForSettings,
  getAuditLogs,
  getIntelligenceData,
  getMasterData,
  getPmPlans,
  saveLineReportSnapshot,
  saveManpowerSettings,
} from '../services/settings';

// ----------------------------------------------------------------------

export const settingsRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/master-data', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getMasterData();
  })
  .get('/api/assets', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getAssetsForSettings();
  })
  .get('/api/pm-plans', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getPmPlans();
  })
  .get('/api/audit-logs', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getAuditLogs();
  })
  .get('/api/intelligence', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getIntelligenceData();
  })
  .get('/api/settings/app', async ({ query, set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'กรุณาเข้าสู่ระบบ' };
    }
    const key = typeof query.key === 'string' ? query.key : '';
    if (!key) {
      set.status = 400;
      return { message: 'key ไม่ถูกต้อง' };
    }
    let fallback: unknown = null;
    if (typeof query.fallback === 'string' && query.fallback.length > 0) {
      try {
        fallback = JSON.parse(query.fallback);
      } catch {
        set.status = 400;
        return { message: 'fallback ไม่ถูกต้อง' };
      }
    }
    return getAppSetting(key, fallback);
  })
  .post('/api/master-data', async ({ body, user }) => {
    return createMasterData(user, (body ?? {}) as Parameters<typeof createMasterData>[1]);
  })
  .post('/api/assets', async ({ body, user }) => {
    return createAsset(user, (body ?? {}) as Parameters<typeof createAsset>[1]);
  })
  .post('/api/pm-plans', async ({ body, user }) => {
    return createPmPlan(user, (body ?? {}) as Parameters<typeof createPmPlan>[1]);
  })
  .post('/api/pm-plans/generate-due', async ({ user }) => {
    return generateDuePmTickets(user);
  })
  .put('/api/settings/manpower', async ({ body, user }) => {
    return saveManpowerSettings(
      user,
      (body ?? {}) as Parameters<typeof saveManpowerSettings>[1]
    );
  })
  .post('/api/reports/line-snapshot', async ({ body, user }) => {
    return saveLineReportSnapshot(
      user,
      (body ?? {}) as Parameters<typeof saveLineReportSnapshot>[1]
    );
  });
