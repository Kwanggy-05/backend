import type { PoolClient } from 'pg';
import type { McUser } from '../../types';
import type { GroupCode } from './repository';
import type { MasterDataGroup, MasterDataItem } from './types';

import pool, { withTransaction } from '../../db/client';
import { audit } from '../../shared/audit';
import { requireRole } from '../../shared/auth-guard';
import { AppError } from '../../shared/errors';
import { requiredId, text } from '../../shared/input';
import * as repo from './repository';

const GROUP_IN_THAI: Record<GroupCode, MasterDataGroup> = {
  location: 'สถานที่',
  zone: 'โซน',
  job_category: 'ประเภทงาน',
  issue_topic: 'หัวข้องาน',
  unit: 'หน่วยนับ',
  department: 'แผนก',
  position: 'ตำแหน่ง',
  section: 'ส่วนงาน',
  breakdown_group: 'กลุ่ม Breakdown',
  part_category: 'ประเภทอะไหล่',
};

export async function getMasterData(): Promise<MasterDataItem[]> {
  return (await repo.listMasterData(pool)).map((row) => ({
    id: row.id,
    group: GROUP_IN_THAI[row.group_code],
    code: row.code,
    name: row.name,
    parentCode: row.parent_code ?? '-',
    order: row.sort_order,
  }));
}

/** The frontend sends '-' for "no parent". */
const chosen = (value: unknown) => (text(value) === '-' ? '' : text(value));

async function findParent(
  client: PoolClient,
  group: GroupCode,
  input: { parentId?: unknown; parentCode?: unknown }
) {
  const id = chosen(input.parentId);
  if (id) {
    const parent = await repo.findById(client, group, requiredId(id, 'ไม่พบรหัสแม่ที่เลือก'));
    if (!parent) throw new AppError('ไม่พบรหัสแม่ที่เลือก');
    return parent;
  }
  const code = chosen(input.parentCode);
  if (code) {
    const parent = await repo.findByCode(client, group, code);
    if (!parent) throw new AppError(`ไม่พบรหัสแม่ ${code}`);
    return parent;
  }
  return null;
}

export type NewMasterData = {
  group?: unknown;
  code?: unknown;
  name?: unknown;
  parentId?: unknown;
  parentCode?: unknown;
  order?: unknown;
};

export async function createMasterData(user: McUser | null, input: NewMasterData) {
  const actor = requireRole(user, ['admin']);
  const group = (Object.keys(GROUP_IN_THAI) as GroupCode[]).find(
    (known) => GROUP_IN_THAI[known] === input.group
  );
  if (!group) throw new AppError('หมวดไม่ถูกต้อง');
  const code = text(input.code);
  const name = text(input.name);
  if (!code || !name) throw new AppError('กรุณากรอกรหัสและชื่อ');
  const order = Number.isFinite(Number(input.order)) ? Number(input.order) : 0;

  const item = await withTransaction(async (client): Promise<MasterDataItem> => {
    const parent = await findParent(client, group, input);
    const id = await repo.insertEntry(client, {
      group,
      code,
      name,
      parentId: parent?.id ?? null,
      order,
    });
    if (!id) throw new AppError('รหัสนี้มีอยู่ในหมวดแล้ว');
    const parentCode = parent?.code ?? '-';
    await audit(client, actor, 'master_data.create', 'master_data', code, {
      groupCode: group,
      name,
      parentCode,
    });
    return { id, group: GROUP_IN_THAI[group], code, name, parentCode, order };
  });
  return { item };
}

/**
 * Finds the entry chosen from a list, or typed as free text. Text that is not in the list yet
 * is added to it. Returns null when neither was given.
 */
export async function resolveEntry(
  client: PoolClient,
  group: GroupCode,
  input: { id: unknown; name: unknown },
  notFound: string
) {
  if (text(input.id)) {
    const entry = await repo.findById(client, group, requiredId(input.id, notFound));
    if (!entry?.is_active) throw new AppError(notFound);
    return entry;
  }
  const name = text(input.name);
  if (!name) return null;
  return (
    (await repo.findActiveByName(client, group, name)) ??
    (await repo.insertFromName(client, group, name))
  );
}
