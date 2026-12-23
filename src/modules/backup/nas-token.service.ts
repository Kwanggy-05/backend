// The keys that let the NAS fetch a backup without signing in.
import type { McUser } from '../../types';
import type { NasTokenRow } from './repository';
import type { NasTokenItem } from './types';

import crypto from 'node:crypto';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { formatBuddhistFull } from '../../shared/format';
import { requiredId, text } from '../../shared/input';
import * as repo from './repository';

const hashToken = (token: string) => crypto.createHash('sha256').update(token).digest('hex');

const toNasToken = (row: NasTokenRow): NasTokenItem => ({
  id: row.id,
  name: row.name,
  maskedToken: row.masked_token,
  createdAt: formatBuddhistFull(row.created_at) ?? '',
  lastUsed: formatBuddhistFull(row.last_used_at) ?? 'ยังไม่เคยใช้งาน',
  lastUsedIp: row.last_used_ip ?? undefined,
  revokedAt: formatBuddhistFull(row.revoked_at) ?? undefined,
  status: row.status === 'active' ? 'ใช้งานอยู่' : 'ยกเลิกแล้ว',
});

export async function getNasTokens(): Promise<NasTokenItem[]> {
  return (await repo.listNasTokens(pool)).map(toNasToken);
}

export async function refreshNasTokens(user: McUser | null) {
  requireRole(user, ['admin']);
  return { items: await getNasTokens() };
}

/** The token itself is only ever shown here; afterwards just its hash is known. */
export async function createNasToken(user: McUser | null, nameInput: unknown) {
  const actor = requireRole(user, ['admin']);
  const name = text(nameInput);
  if (!name) throw new AppError('กรุณาระบุชื่อ Token');
  const plaintextToken = `nas_${crypto.randomBytes(24).toString('hex')}`;

  const item = await withTransaction(async (client) => {
    const row = await repo.insertNasToken(client, {
      name,
      tokenHash: hashToken(plaintextToken),
      maskedToken: `${plaintextToken.slice(0, 10)}••••••••`,
      createdBy: actor.id,
    });
    await audit(client, actor, 'nas_token.create', 'nas_token', row.id, { name });
    return toNasToken(row);
  });
  return { item, plaintextToken };
}

/** Revoking a token twice is harmless. */
export async function revokeNasToken(user: McUser | null, tokenId: string) {
  const actor = requireRole(user, ['admin']);
  const id = requiredId(tokenId, 'ไม่พบ Token');
  await withTransaction(async (client) => {
    const token = await repo.lockNasToken(client, id);
    if (!token) throw new AppError('ไม่พบ Token');
    if (token.status === 'revoked') return;
    await repo.setNasTokenRevoked(client, token.id);
    await audit(client, actor, 'nas_token.revoke', 'nas_token', token.id, {});
  });
}

/** Checks the token sent by a NAS and notes that it was used. */
export const acceptNasToken = (token: string, ip: string | null) =>
  repo.useNasToken(pool, hashToken(token), ip);
