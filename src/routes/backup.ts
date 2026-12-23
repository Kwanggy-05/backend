import crypto from 'node:crypto';

import { Elysia } from 'elysia';

import { authPlugin } from '../shared/auth-guard';
import { errText } from '../shared/errors';
import { query } from '../db/client';
import {
  createBackup,
  createNasToken,
  getBackupSummary,
  getNasTokens,
  refreshNasTokens,
  revokeNasToken,
} from '../services/backup';

// ----------------------------------------------------------------------

function extractToken(request: Request) {
  const auth = request.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) {
    return auth.slice(7).trim();
  }
  return request.headers.get('x-nas-token')?.trim() || null;
}

export const backupRoutes = new Elysia()
  .use(authPlugin)
  .get('/api/maintenance-control/backup/export', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'กรุณาเข้าสู่ระบบ' };
    }
    if (!user.roles.admin) {
      set.status = 403;
      return { message: 'ไม่มีสิทธิ์สำรองข้อมูล' };
    }

    try {
      const backup = await createBackup({
        mode: 'manual',
        triggeredBy: user.id,
        source: 'manual-download',
      });

      return new Response(backup.json, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${backup.filename}"`,
          'Cache-Control': 'no-store',
          'X-Backup-Run-Id': backup.runId,
        },
      });
    } catch (err) {
      set.status = 500;
      return { message: errText(err, 'สำรองข้อมูลไม่สำเร็จ') };
    }
  })
  .get('/api/maintenance-control/nas/backup', async ({ request, set }) => {
    const token = extractToken(request);
    if (!token) {
      set.status = 401;
      return { message: 'Missing NAS token' };
    }

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const tokenRes = await query<{
      id: number;
      status: 'active' | 'revoked';
      name: string;
    }>(
      `SELECT id, status::text AS status, name
       FROM nas_tokens
       WHERE token_hash = $1
       LIMIT 1`,
      [tokenHash]
    );

    const row = tokenRes.rows[0];
    if (!row || row.status !== 'active') {
      set.status = 401;
      return { message: 'Invalid or revoked NAS token' };
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      null;

    await query(
      `UPDATE nas_tokens
       SET last_used_at = now(), last_used_ip = $2
       WHERE id = $1`,
      [row.id, ip]
    );

    try {
      const backup = await createBackup({
        mode: 'auto_pull',
        triggeredBy: null,
        source: 'nas-auto-pull',
      });

      return new Response(backup.json, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Content-Disposition': `attachment; filename="${backup.filename}"`,
          'Cache-Control': 'no-store',
          'X-Backup-Run-Id': backup.runId,
        },
      });
    } catch (err) {
      set.status = 500;
      return { message: errText(err, 'Backup failed') };
    }
  })
  .get('/api/nas-tokens', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getNasTokens();
  })
  .post('/api/nas-tokens', async ({ body, user }) => {
    const { name } = (body ?? {}) as { name?: string };
    return createNasToken(user, String(name ?? ''));
  })
  .delete('/api/nas-tokens/:tokenId', async ({ params, user }) => {
    return revokeNasToken(user, params.tokenId);
  })
  .post('/api/nas-tokens/refresh', async ({ user }) => {
    return refreshNasTokens(user);
  })
  .get('/api/backup/summary', async ({ set, user }) => {
    if (!user) {
      set.status = 401;
      return { message: 'Unauthenticated' };
    }
    return getBackupSummary();
  });
