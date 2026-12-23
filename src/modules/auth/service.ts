// Signing in and out, and keeping track of who is online.
import type { McUser } from '../../types';

import crypto from 'node:crypto';

import pool from '../../db/client';
import { auditAccess, type ClientInfo } from '../../shared/audit';
import { SESSION_TTL_SECONDS } from './cookie';
import { toUser } from './mapper';
import { verifyPassword } from './password';
import * as repo from './repository';

/** Only this is stored, so a copy of the database does not let anyone in. */
const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

export async function getUserByToken(token: string | null): Promise<McUser | null> {
  const row = token ? await repo.findUserBySession(pool, hashToken(token)) : null;
  return row && toUser(row);
}

type SignInResult =
  | { ok: true; token: string; expiresAt: Date; user: McUser }
  | { ok: false; status: 401 | 403; message: string };

export async function signIn(
  employeeCode: string,
  password: string,
  client: ClientInfo
): Promise<SignInResult> {
  const account = await repo.findAccount(pool, employeeCode);
  const detail = { employeeCode };

  // The same answer for an unknown user and a wrong password, so nobody can probe for accounts.
  if (!account || !verifyPassword(password, account.password_hash)) {
    await auditAccess(pool, {
      action: 'account.login_failed',
      actorId: null,
      actorName: account?.full_name ?? employeeCode,
      accountId: account?.id ?? null,
      detail,
      client,
    });
    return { ok: false, status: 401, message: 'รหัสพนักงานหรือรหัสผ่านไม่ถูกต้อง' };
  }
  if (account.account_status !== 'active') {
    return { ok: false, status: 403, message: 'บัญชีนี้ถูกระงับการใช้งาน' };
  }

  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  const user = toUser(account);
  await repo.insertSession(pool, {
    userId: account.id,
    tokenHash: hashToken(token),
    client,
    expiresAt,
  });
  await repo.setOnline(pool, account.id);
  await auditAccess(pool, {
    action: 'account.login',
    actorId: user.id,
    actorName: user.fullName,
    accountId: user.id,
    detail,
    client,
  });
  return { ok: true, token, expiresAt, user };
}

export async function signOut(token: string | null, client: ClientInfo) {
  if (!token) return;
  const user = await getUserByToken(token);
  const userId = await repo.revokeSession(pool, hashToken(token));
  if (userId) await repo.refreshOnline(pool, userId);
  if (user) {
    await auditAccess(pool, {
      action: 'account.logout',
      actorId: user.id,
      actorName: user.fullName,
      accountId: user.id,
      client,
    });
  }
}

/** Returns false when the session is no longer valid. */
export async function heartbeat(token: string | null) {
  const userId = token ? await repo.touchSession(pool, hashToken(token)) : null;
  if (!userId) return false;
  await repo.setOnline(pool, userId);
  return true;
}

export async function goOffline(token: string | null) {
  const userId = token ? await repo.idleSession(pool, hashToken(token)) : null;
  if (userId) await repo.refreshOnline(pool, userId);
}
