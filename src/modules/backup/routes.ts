import { Elysia } from 'elysia';

import { authPlugin } from '../../shared/auth-guard';
import { errText, respond } from '../../shared/errors';
import { clientInfo } from '../../shared/request';
import { doc } from '../../shared/schema';
import { createBackup, getBackupSummary } from './backup.service';
import {
  acceptNasToken,
  createNasToken,
  getNasTokens,
  refreshNasTokens,
  revokeNasToken,
} from './nas-token.service';
import { tokenBody } from './schema';

const UNAUTHENTICATED = { message: 'Unauthenticated' };

/** From "Authorization: Bearer ..." or the x-nas-token header. */
function nasToken(request: Request) {
  const bearer = request.headers.get('authorization')?.match(/^bearer (.*)$/i)?.[1];
  return (bearer ?? request.headers.get('x-nas-token'))?.trim() || null;
}

const download = (backup: Awaited<ReturnType<typeof createBackup>>) =>
  new Response(backup.json, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${backup.filename}"`,
      'Cache-Control': 'no-store',
      'X-Backup-Run-Id': backup.runId,
    },
  });

// Read handlers must be async; see modules/tickets/routes.ts.
export const backupRoutes = new Elysia({ prefix: '/api', tags: ['สำรองข้อมูล'] })
  .use(authPlugin)

  .get('/maintenance-control/backup/export', async ({ user, status }) => {
    if (!user) return status(401, { message: 'กรุณาเข้าสู่ระบบ' });
    if (!user.roles.admin) return status(403, { message: 'ไม่มีสิทธิ์สำรองข้อมูล' });
    try {
      return download(await createBackup('manual', user));
    } catch (err) {
      return status(500, { message: errText(err, 'สำรองข้อมูลไม่สำเร็จ') });
    }
  }, doc('ดาวน์โหลดไฟล์สำรองข้อมูล (admin)'))
  .get('/maintenance-control/nas/backup', async ({ request, status }) => {
    const token = nasToken(request);
    if (!token) return status(401, { message: 'Missing NAS token' });
    if (!(await acceptNasToken(token, clientInfo(request).ip))) {
      return status(401, { message: 'Invalid or revoked NAS token' });
    }
    try {
      return download(await createBackup('auto_pull', null));
    } catch (err) {
      return status(500, { message: errText(err, 'Backup failed') });
    }
  }, doc('NAS ดึงไฟล์สำรองข้อมูล ใช้ token แทนการ login'))
  .get(
    '/backup/summary',
    async ({ user, status }) => (user ? getBackupSummary() : status(401, UNAUTHENTICATED)),
    doc('จำนวนข้อมูลและการสำรองครั้งล่าสุด')
  )

  .get(
    '/nas-tokens',
    async ({ user, status }) => (user ? getNasTokens() : status(401, UNAUTHENTICATED)),
    doc('token ของ NAS (ไม่แสดงตัว token)')
  )
  .post(
    '/nas-tokens',
    ({ body, user }) => respond('สร้าง Token ไม่สำเร็จ', () => createNasToken(user, body?.name)),
    { body: tokenBody, ...doc('สร้าง token ให้ NAS แสดงตัว token ครั้งเดียว') }
  )
  .post(
    '/nas-tokens/refresh',
    ({ user }) => respond('ตรวจสอบสถานะ Token ไม่สำเร็จ', () => refreshNasTokens(user)),
    doc('ดูสถานะ token ล่าสุด')
  )
  .delete(
    '/nas-tokens/:tokenId',
    ({ params, user }) =>
      respond('ยกเลิก Token ไม่สำเร็จ', () => revokeNasToken(user, params.tokenId)),
    doc('ยกเลิก token')
  );
